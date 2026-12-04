# K8 外壳对照图渲染（Blender 5.2.1 LTS，无头）
#
#   blender -b --factory-startup --python k8_render.py
#   K8_ENGINE=cycles blender -b --factory-startup --python k8_render.py   # Cycles / OptiX
#
# 读同目录 k8-shell.glb，渲染 4 个机位到同目录 renders/：
#   follow / rear-34 / front-34 / side
# 坐标（导入后 Blender 坐标）：+Y 车头、+X 左、+Z 上，原点在车中心地面。

import math
import os
import sys
import time

import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
GLB_PATH = os.path.join(SCRIPT_DIR, "k8-shell.glb")
OUT_DIR = os.path.join(SCRIPT_DIR, "renders")

RES_X, RES_Y = 1280, 720
SAMPLES = 64
SUN_ELEVATION_DEG = 50.0
SUN_AZIMUTH_DEG = 35.0  # 从 +Y（车头）起，向 +X（车左）量

# 车身中心在原点（地面），机位看向“车身中心偏高 1.6 m”
BODY_CENTER = Vector((0.0, 0.0, 0.0))
LOOK_HEIGHT = 1.6

# 相机直接看到的渲染背景：中深灰 #4a4f52（sRGB ≈ 0.29）
BG_SRGB_8BIT = (0x4A, 0x4F, 0x52)


def log(msg):
    print("[k8] " + msg, flush=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def bg_linear_color():
    # 视图变换是 Standard，显示值 = sRGB 编码后的线性值，所以按 sRGB 反算回线性
    r, g, b = (srgb_to_linear(v / 255.0) for v in BG_SRGB_8BIT)
    return (r, g, b, 1.0)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    return scene


def import_glb(path):
    if not os.path.isfile(path):
        raise SystemExit("[k8] 找不到模型文件: " + path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    log("导入 %s，对象 %d 个" % (os.path.basename(path), len(new)))
    return new


def make_material(name, color, roughness=0.8, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def build_ground():
    bpy.ops.mesh.primitive_plane_add(size=400.0, location=(0.0, 0.0, 0.0))
    ground = bpy.context.active_object
    ground.name = "K8_Ground"
    ground.data.materials.append(make_material("K8_GroundMat", (0.32, 0.32, 0.33), 0.9))
    return ground


def sun_direction(elevation_deg, azimuth_deg):
    el = math.radians(elevation_deg)
    az = math.radians(azimuth_deg)
    return Vector((math.cos(el) * math.sin(az), math.cos(el) * math.cos(az), math.sin(el))).normalized()


def build_sun():
    d = sun_direction(SUN_ELEVATION_DEG, SUN_AZIMUTH_DEG)
    light = bpy.data.lights.new("K8_Sun", "SUN")
    light.energy = 4.0
    light.angle = math.radians(1.5)
    for attr, value in (("use_shadow", True), ("use_contact_shadow", True)):
        if hasattr(light, attr):
            setattr(light, attr, value)
    obj = bpy.data.objects.new("K8_Sun", light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = d * 40.0
    # 灯光沿自身 -Z 照射：让 +Z 指向太阳方向
    obj.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return obj


def build_world(scene):
    world = bpy.data.worlds.new("K8_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky_set = False
    for sky_type in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE", "PREETHAM"):
        try:
            sky.sky_type = sky_type
            sky_set = True
            break
        except (TypeError, AttributeError):
            continue
    if sky_set:
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(SUN_ELEVATION_DEG)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(SUN_AZIMUTH_DEG)
        if hasattr(sky, "sun_disc"):
            sky.sun_disc = False  # 直射光由 Sun 灯负责，避免重复
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = 0.25 if sky.sky_type in ("MULTIPLE_SCATTERING", "NISHITA") else 1.0
    else:
        bg.inputs["Color"].default_value = (0.55, 0.68, 0.85, 1.0)
        bg.inputs["Strength"].default_value = 1.0
        log("Sky Texture 类型不可用，退回纯色天空")

    # 背景只对相机光线固定为中深灰；天空仍然负责环境光照，不影响车身曝光和地面接影
    cam_bg = nt.nodes.new("ShaderNodeBackground")
    cam_bg.inputs["Color"].default_value = bg_linear_color()
    cam_bg.inputs["Strength"].default_value = 1.0
    light_path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(light_path.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(bg.outputs["Background"], mix.inputs[1])
    nt.links.new(cam_bg.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return world


def setup_engine(scene):
    want = (os.environ.get("K8_ENGINE") or "").strip().lower()
    if want == "cycles":
        scene.render.engine = "CYCLES"
        cycles = scene.cycles
        cycles.samples = SAMPLES
        cycles.use_denoising = True
        device_used = "CPU"
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for dev_type in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
                try:
                    prefs.compute_device_type = dev_type
                except TypeError:
                    continue
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == dev_type]
                if gpus:
                    for d in prefs.devices:
                        d.use = d in gpus
                    cycles.device = "GPU"
                    device_used = dev_type
                    break
        except Exception as exc:  # 无 GPU 时退回 CPU
            log("GPU 设备不可用，使用 CPU：%s" % exc)
        log("引擎 CYCLES（%s），采样 %d" % (device_used, SAMPLES))
    else:
        scene.render.engine = "BLENDER_EEVEE"
        eevee = scene.eevee
        for attr, value in (
            ("taa_render_samples", SAMPLES),
            ("use_shadows", True),
            ("use_raytracing", True),
            ("use_gtao", True),
        ):
            if hasattr(eevee, attr):
                try:
                    setattr(eevee, attr, value)
                except (TypeError, AttributeError):
                    pass
        log("引擎 BLENDER_EEVEE，采样 %d" % SAMPLES)


def setup_render(scene):
    r = scene.render
    r.resolution_x = RES_X
    r.resolution_y = RES_Y
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.film_transparent = False
    r.use_file_extension = True
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except TypeError:
        pass


def look_at(obj, target):
    direction = (Vector(target) - obj.location).normalized()
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def make_camera(scene, name):
    cam = bpy.data.cameras.new("K8_Cam_" + name)
    obj = bpy.data.objects.new("K8_Cam_" + name, cam)
    scene.collection.objects.link(obj)
    cam.clip_start = 0.1
    cam.clip_end = 1000.0
    return obj


def camera_follow(scene):
    # 车后 15 m、行驶方向右侧 1.9 m（右侧 = -X）、高 6 m；看向车前 30 m、高 1.7 m
    cam = make_camera(scene, "follow")
    cam.location = Vector((-1.9, -15.0, 6.0))
    look_at(cam, (0.0, 30.0, 1.7))
    cam.data.type = "PERSP"
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle_y = math.radians(58.0)
    return cam


def camera_rear34(scene):
    cam = make_camera(scene, "rear-34")
    cam.location = Vector((7.0, -12.0, 3.2))
    look_at(cam, BODY_CENTER + Vector((0.0, 0.0, LOOK_HEIGHT)))
    cam.data.type = "PERSP"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.lens = 35.0
    return cam


def camera_front34(scene):
    cam = make_camera(scene, "front-34")
    cam.location = Vector((7.0, 12.0, 3.2))
    look_at(cam, BODY_CENTER + Vector((0.0, 0.0, LOOK_HEIGHT)))
    cam.data.type = "PERSP"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.lens = 35.0
    return cam


def camera_side(scene):
    # 正侧正交：相机在车左侧（+X），画面宽 11.6 m，车头朝画面右
    cam = make_camera(scene, "side")
    cam.location = Vector((30.0, 0.0, LOOK_HEIGHT))
    look_at(cam, (0.0, 0.0, LOOK_HEIGHT))
    cam.data.type = "ORTHO"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.ortho_scale = 11.6
    return cam


def main():
    t_all = time.perf_counter()
    scene = reset_scene()
    import_glb(GLB_PATH)
    build_ground()
    build_sun()
    build_world(scene)
    setup_engine(scene)
    setup_render(scene)
    os.makedirs(OUT_DIR, exist_ok=True)

    shots = (
        ("follow", camera_follow),
        ("rear-34", camera_rear34),
        ("front-34", camera_front34),
        ("side", camera_side),
    )

    for name, builder in shots:
        cam = builder(scene)
        scene.camera = cam
        path = os.path.join(OUT_DIR, "k8_%s.png" % name)
        scene.render.filepath = path
        t0 = time.perf_counter()
        bpy.ops.render.render(write_still=True)
        dt = time.perf_counter() - t0
        log("%s -> %s (%.2f s)" % (name, path, dt))

    log("全部完成，总耗时 %.2f s" % (time.perf_counter() - t_all))


if __name__ == "__main__":
    main()
