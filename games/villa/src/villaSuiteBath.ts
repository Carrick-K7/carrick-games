import * as THREE from 'three';
import type { FittedCaseBuilder } from './villaCabinetDressings.js';
import { formedTube, panel, surround, vessel, type XYZ } from './villaFittingGeometry.js';
import { casting, circleXY, rectXY } from './villaFurnitureForms.js';

interface BathFinishes {
  oak: THREE.Material;
  walnut: THREE.Material;
  nickel: THREE.Material;
  stone: THREE.Material;
  cream: THREE.Material;
}

/** Basin mixer measured up from the top of the stone. The sweep is hollow
 * right up to the rolled aerator. The lever projects into the clear space
 * beside the wall and behind the bowl, seated in its own transverse boss. */
export function fitVanityMixer(b: FittedCaseBuilder, {nickel,cream}: BathFinishes, x: number) {
  b.at(x, .88, -.294, 0, () => {
    b.geometry(vessel([[.034,0],[.036,.003],[.036,.008],[.032,.012],[.025,.013],
      [.025,.110],[.024,.115],[.016,.116]], 14), nickel, [0,0,0]);
    // Quarter arcs blend the rising stem into the shallow arch and return.
    b.geometry(formedTube([
      [0,.113,0,.016],[0,.252,0,.016],[0,.284,.004,.016],[0,.314,.016,.016],
      [0,.340,.037,.016],[0,.357,.064,.016],[0,.365,.093,.016],[0,.364,.126,.016],
      [0,.354,.159,.016],[0,.335,.184,.016],[0,.314,.195,.016],
      [0,.303,.196,.016],[0,.301,.196,.019],[0,.294,.196,.019],
    ],12,.0025,[1,0,0]), nickel, [0,0,0]);
    b.geometry(vessel([[.017,.015],[.020,.023],[.020,.047],[.017,.050],[0,.050]], 12),
      nickel, [0,.077,0], [0,0,-Math.PI/2]);
    b.geometry(formedTube([[.040,.083,0,.007],[.043,.104,.004,.006],[.047,.165,.025,.0055],
      [.048,.181,.031,.006],[.048,.184,.032,.004]],10,0,[1,0,0]), nickel, [0,0,0]);
    b.geometry(vessel([[.011,0],[.011,.0015],[.009,.0025],[0,.0025]],10),
      cream, [.049,.077,0], [0,0,-Math.PI/2]);
  });
}

/** A removable walnut tray between the bowls. Its lipped edge keeps the
 * soap and unglazed bases away from the pale mineral worktop. */
export function fitBasinTray(b: FittedCaseBuilder, { oak, walnut, nickel, cream, stone }: BathFinishes) {
  const flat: XYZ = [-Math.PI / 2, 0, 0];
  b.geometry(panel(.915,.46,.049,.018,.004),walnut,[.03,.889,0],flat);
  b.geometry(surround(.91,.455,.046,[[0,-.004],[0,.006],[.004,.010],[.010,.010],[.014,0]],4), oak,[.03,.898,0],flat);
  b.at(0,.898,0,0,() => {
    b.geometry(vessel([[0,0],[.041,0,.036],[.051,.008,.043],[.049,.145,.041],[.043,.157,.037],
      [.021,.165,.018],[.019,.180,.017]],14,.65),cream,[-.23,0,-.09]);
    b.geometry(formedTube([[0,0,0,.021],[0,.013,0,.021],[0,.016,0,.009],[0,.044,0,.010],
      [0,.047,.014,.011],[0,.043,.053,.009]],9),nickel,[-.23,.173,-.09]);
    b.geometry(vessel([[0,0],[.126,0,.061],[.146,.013,.083],[.148,.029,.084],[.136,.030,.075],[.118,.014,.063],[0,.014]],18,.67),
      cream,[.29,0,.096]);
    b.geometry(vessel([[0,0],[.067,.001,.035],[.075,.009,.040],[.070,.029,.037],[.053,.035,.028],[0,.036]],16,.71),stone,[.30,.014,.099]);
    b.geometry(vessel([[0,0],[.047,0],[.052,.004],[.059,.116],[.057,.122],[.053,.122],
      [.051,.117],[.046,.018],[.040,.011],[0,.011]],20), cream,[0,0,-.042]);
    b.geometry(vessel([[.056,.089],[.058,.090],[.058,.094],[.056,.095]],20), nickel,[0,0,-.042]);
    for (const side of [-1,1]) {
      const origin: XYZ = [side*.012,.011,-.042 + side*.012], tilt: XYZ = [.044,0,-side*.247];
      b.geometry(formedTube([[0,0,0,.005],[0,.017,0,.008],[0,.11,0,.006],[0,.163,.004,.004],
        [0,.177,.005,.007],[0,.206,.005,.007],[0,.21,.005,.004]],7,0,[1,0,0]), side < 0 ? walnut : oak, origin, tilt);
      for (let i=0; i<6; i++) {
        b.geometry(new THREE.BoxGeometry(.010,.0037,.012).translate(0,.18+i*.0048,.016), cream, origin, tilt);
      }
    }
  });
}

/** Four protected feet land on the flat part of the curved rim. The narrow
 * centre slots drain directly to the bath between the towel and salts. */
export function fitBathBridge(b: FittedCaseBuilder, { oak, walnut, nickel, stone, cream }: BathFinishes) {
  const flat: XYZ = [-Math.PI / 2, 0, 0];
  for (const x of [-.614, .614]) {
    for (const z of [.41, .585]) {
      b.geometry(vessel([[0,0],[.012,0],[.014,.003],[.014,.010],[.012,.012],[0,.012]],10), nickel, [x,.651,z]);
    }
    b.geometry(panel(.048,.305,.014,.022,.003), oak, [x,.674,.5], flat);
  }
  const slots = Array.from({ length: 5 }, (_, i) => rectXY(.018,.199,.009,(i - 2) * .045,0));
  b.geometry(casting(rectXY(1.288,.324,.041),.029,slots), walnut, [0,.6995,.50], flat);
  b.geometry(surround(1.288,.324,.041, [[0,-.005],[0,.004],[.003,.009],[.011,.010],[.018,.004],[.020,0]],4),
    oak, [0,.714,.50], flat);
  // An open, footed ceramic pot. The fill terminates inside the mouth and the
  // turned lid rests on its seating ring alongside, knob facing up.
  b.at(.241,.714,.50,0,() => {
    b.geometry(vessel([[0,.009],[.051,.009],[.057,0],[.066,0],[.068,.010],[.088,.024],[.095,.042],
      [.095,.108],[.091,.122],[.087,.126],[.081,.125],[.078,.119],[.083,.097],[.083,.045],[.072,.031],[0,.022]],24), cream);
    b.geometry(vessel([[.094,.072],[.096,.073],[.096,.079],[.094,.080]],24), nickel);
    b.geometry(vessel([[.082,.101],[.061,.114],[.023,.118],[0,.120]],24), stone);
    for (let i=0; i<24; i++) {
      const a = i * 2.40, r = .033 + .039 * (i / 24), z = r * Math.sin(a);
      if (Math.abs(z) < .018) continue;
      const high = r < .061 ? .118 - .004 * (r - .023) / .038 : .114 - .013 * (r - .061) / .021;
      b.geometry(new THREE.OctahedronGeometry(.004 + .001 * Math.sin(i)), cream,
        [r * Math.cos(a), high, z],[.32,i,.1*i]);
    }
    b.geometry(vessel([[0,0],[.071,0],[.074,.007],[.091,.008],[.094,.012],[.088,.019],[.047,.027],[0,.029]],24),
      cream, [.218,0,0]);
    b.geometry(vessel([[.015,0],[.016,.004],[.009,.010],[.009,.018],[.019,.022],[.018,.030],[0,.033]],16),
      nickel, [.218,.027,0]);
    // The bowl nests in the salt. The flat handle rests across the raised lip.
    b.geometry(vessel([[0,0],[.014,.002,.011],[.032,.012,.020],[.033,.016,.021],[.029,.016,.017],
      [.021,.009,.012],[0,.005]],14), oak, [.003,.116,0]);
    b.geometry(formedTube([[-.025,.126,0,.003,.005],[-.051,.128,0,.003,.006],[-.089,.129,0,.003,.007],
      [-.16,.131,0,.004,.009],[-.167,.131,0,.003,.005]],7), oak);
  });
}

/** A deck-mounted supply and a second, smaller handset on the riser.
 * The flexible return hangs clear of the receiver and the slotted trench. */
export function fitShowerHardware(b: FittedCaseBuilder, { nickel, cream, stone, walnut }: BathFinishes) {
  b.geometry(vessel([[0,.076],[.050,.076],[.052,.083],[.049,.090],[.027,.101],[.023,.114],
    [.018,.128],[.018,.634],[.022,.641],[.022,.658]],16), nickel, [.67,0,.67]);
  b.geometry(formedTube([[.67,.80,.67,.019],[.616,.80,.67,.019],[.596,.796,.67,.014],
    [.582,.777,.67,.014],[.582,.755,.67,.014]],10), nickel);
  b.geometry(formedTube([[.582,.757,.67,.010],[.568,.567,.655,.009],[.546,.445,.644,.009],
    [.514,.367,.634,.009],[.475,.323,.631,.009],[.434,.309,.632,.009],[.394,.316,.640,.009],
    [.355,.357,.653,.009],[.328,.435,.668,.009],[.313,.611,.683,.009],[.312,.88,.704,.009],
    [.31,1.224,.728,.009]],8), nickel);
  // Both the holder and its clamp return to the riser. No wall fixing is
  // projected across the full-height fluted glazing behind the hardware.
  b.beam([.67,1.323,.67],[.31,1.323,.728],.014,nickel,10);
  for (const x of [.67,.31]) {
    b.geometry(vessel([[.018,-.019],[.025,-.016],[.026,.016],[.018,.020]],12),nickel,[x,1.323,x === .67 ? .67 : .728]);
  }
  b.geometry(formedTube([[.31,1.219,.728,.014],[.31,1.249,.728,.018],[.31,1.403,.728,.016],
    [.31,1.431,.724,.017],[.31,1.458,.709,.021],[.31,1.479,.681,.024]],12,0,[1,0,0]),nickel);
  b.geometry(vessel([[0,-.017],[.031,-.015],[.066,-.004],[.070,.003],[.066,.012],[.059,.013],
    [.057,.008],[0,.007]],18),nickel,[.31,1.488,.671],[-1.99,0,0]);
  const jets = Array.from({length: 13}, (_, i) => {
    const a = i * 2.4, r = .046 * Math.sqrt(i / 12);
    return circleXY(r * Math.cos(a), r * Math.sin(a), .003, 5);
  });
  b.geometry(casting(circleXY(0,0,.058,18),.003,jets), cream, [.31,1.484,.662], [Math.PI / 2 - 1.99,0,0]);
  // Bottom glazing channels wrap the leaves without crossing the open side.
  b.box(0,.091,.89,1.761,.024,.032,nickel,.003);
  b.box(-.86,.091,0,.032,.024,1.80,nickel,.003);
  // A shallow shelf fixed through the dry return. The open slots are clear
  // of the two bottle bases and the retaining bar sits on both cheeks.
  b.at(-.393,1.037,.766,0,() => {
    for (const x of [-.221,.221]) {
      b.geometry(formedTube([[x,.045,.119,.012],[x,.045,.108,.012],[x,.036,.099,.009],
        [x,-.002,.099,.008],[x,-.012,.093,.008],[x,-.016,.075,.008],[x,-.016,-.076,.008],
        [x,-.010,-.094,.008],[x,.007,-.10,.008],[x,.073,-.10,.008]],8,0,[1,0,0]),nickel);
    }
    b.beam([-.227,.072,-.10],[.227,.072,-.10],.007,nickel,8);
    const slots = [-.18,0,.18].map(x => rectXY(.013,.10,.005,x,0));
    b.geometry(casting(rectXY(.486,.18,.023),.016,slots),stone,[0,0,0],[-Math.PI/2,0,0]);
    for (const x of [-.098,.098]) {
      const h = x < 0 ? .201 : .152;
      b.geometry(vessel([[0,0],[.042,0],[.047,.009],[.047,h-.047],[.043,h-.029],[.022,h-.018],
        [.018,h],[0,h]],16,.67),x < 0 ? cream : stone,[x,.008,0]);
      b.geometry(vessel([[.018,0],[.023,.004],[.023,.029],[.019,.032],[0,.032]],14),walnut,[x,h+.006,0]);
      b.geometry(vessel([[.046,0],[.048,.001],[.048,.009],[.046,.010]],16,.67),nickel,[x,.074,0]);
    }
  });
}
