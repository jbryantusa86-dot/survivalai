/* Reference coordinates independently checked against PROJ WGS84 UTM. */
const assert=require('node:assert/strict');
const {convert}=require('../assets/js/field-coordinates.js');
const cases=[
 [34.96,-89.83,16,241595.844159,3872265.706513,'16S BD 41595 72265'],
 [0,3,31,500000,0,'31N EA 00000 00000'],
 [48.8582,2.2945,31,448251.795206,5411932.677670,'31U DQ 48251 11932'],
 [-33.8568,151.2153,56,334900.569652,6252288.752888,'56H LH 34900 52288'],
 [60,6,32,332705.178876,6655205.483635],
 [78,20,33,615914.524877,8663320.201404]
];
for(const [lat,lon,zone,e,n,m] of cases){const r=convert(lat,lon);assert.equal(r.zone,zone);assert.ok(Math.abs(r.easting-e)<.5,JSON.stringify(r));assert.ok(Math.abs(r.northing-n)<.5,JSON.stringify(r));if(m)assert.equal(r.mgrs,m);}
assert.throws(()=>convert(85,0),RangeError);
assert.throws(()=>convert(0,181),RangeError);
console.log('Field coordinate fixtures passed');
