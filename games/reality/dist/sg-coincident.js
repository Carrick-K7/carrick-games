// Source IDs and node lists stay addressable for audits and old saves.
// At shared OSM nodes a second copy of the same movement must not create
// an alternative around a gate or a restricted turn. Only exact geometry
// with the same physical deck is consolidated. See check-road-identity.
export const coincident=new Map([
 [135163,43769],  // Private Jalan Semchek, reversed Ladang Avenue 1 label.
 [142693,142694], // Same two service nodes, opposite point order.
 [143527,143525], // Identical driveway, including its direction.
 [143375,137828]  // Last eleven segments of the Ophir Road connector.
])
export const canonicalRoad=id=>coincident.get(id)??id
