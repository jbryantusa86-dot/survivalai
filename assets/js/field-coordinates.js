/* Last Light: WGS84 forward UTM and MGRS, non-polar coverage.
   Standard transverse Mercator series with special Norway/Svalbard zones.
   MGRS digits are truncated, not rounded. Grid output does not improve GPS accuracy. */
(function(root){
  'use strict';
  function convert(lat,lon){
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -80||lat>=84||lon< -180||lon>180)throw new RangeError('UTM/MGRS supported from 80°S to below 84°N; longitude -180° to 180°.');
    let zone=Math.min(60,Math.floor((lon+180)/6)+1);
    if(lat>=56&&lat<64&&lon>=3&&lon<12)zone=32;
    if(lat>=72&&lat<84&&lon>=0&&lon<42)zone=lon<9?31:lon<21?33:lon<33?35:37;
    const a=6378137, f=1/298.257223563, e2=f*(2-f), ep=e2/(1-e2), k=.9996;
    const rad=Math.PI/180,p=lat*rad, sin=Math.sin(p),cos=Math.cos(p),tan=Math.tan(p);
    const n=a/Math.sqrt(1-e2*sin*sin),t=tan*tan,c=ep*cos*cos,A=(lon-(zone*6-183))*rad*cos;
    const m=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
    const E=500000+k*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*ep)*A**5/120);
    const N=k*(m+n*tan*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*ep)*A**6/720))+(lat<0?10000000:0);
    const band='CDEFGHJKLMNPQRSTUVWX'[Math.min(19,Math.floor((lat+80)/8))];
    const columns=['ABCDEFGH','JKLMNPQR','STUVWXYZ'][(zone-1)%3];
    const col=columns[Math.floor(E/100000)-1];
    const rows='ABCDEFGHJKLMNPQRSTUV';
    const row=rows[(Math.floor(N/100000)+(zone%2===0?5:0))%20];
    if(!col||!row||!band)throw new RangeError('Coordinate outside supported grid');
    const digits=v=>String(Math.floor(v%100000)).padStart(5,'0');
    return {zone,band,hemisphere:lat<0?'S':'N',easting:E,northing:N,
      utm:zone+(lat<0?'S':'N')+' '+Math.round(E)+' E '+Math.round(N)+' N',
      mgrs:zone+band+' '+col+row+' '+digits(E)+' '+digits(N)};
  }
  const api={convert};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.LastLightCoordinates=api;
})(typeof globalThis!=='undefined'?globalThis:this);
