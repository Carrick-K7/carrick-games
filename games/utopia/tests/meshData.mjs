// Match the values at the WebGL vertex shader, including normalized integer
// attributes and ShaderMaterial's default UVs for untextured CAD parts.
export function meshData(g) {
  const { position, normal, uv } = g.attributes
  if (!position || !normal || normal.count !== position.count || (uv && uv.count !== position.count))
    throw Error('Invalid vertex attributes')
  const count = g.index?.count ?? position.count
  const positions = new Array(3 * count), normals = new Array(3 * count), tex = new Array(2 * count)
  for (let j = 0; j < count; j++) {
    const i = g.index ? g.index.getX(j) : j
    if (!(i >= 0 && i < position.count)) throw Error('Mesh index outside vertex buffer')
    positions[3 * j] = position.getX(i)
    positions[3 * j + 1] = position.getY(i)
    positions[3 * j + 2] = position.getZ(i)
    normals[3 * j] = normal.getX(i)
    normals[3 * j + 1] = normal.getY(i)
    normals[3 * j + 2] = normal.getZ(i)
    tex[2 * j] = uv?.getX(i) ?? 0
    tex[2 * j + 1] = uv?.getY(i) ?? 0
  }
  return [positions, normals, tex]
}
