/*
  原始資料抓取腳本（在一般瀏覽器的開發者工具 Console 執行）。
  為什麼在瀏覽器跑：Valhalla、AWS Terrain Tiles、Overpass 都允許 CORS，
  在一般網頁的 Console 就能抓。建議先開 https://router.project-osrm.org/ 這類空白頁再執行。
  執行完會下載 moto_route_data.json，改名成 data/raw.json 放回專案。北宜那段同理，產出 beiyi_raw.json。

  要改路線：改 WAYPOINTS（經緯度、type: break=停靠點／through=只是經過），重跑後執行 npm run build。
*/
const WAYPOINTS = [ // [lon, lat, type]
  [121.519549,25.0527591,'break'], [121.2905,24.8829,'through'], [121.3604787,24.7003179,'break'],
  [121.5532,24.6438,'through'], [121.7697819,24.8211486,'break'], [121.9018803,24.9414217,'break'],
  [121.9497,25.0074,'through'], [121.8658629,25.0323562,'break'], [121.7228,25.0238,'through'],
  [121.6156,25.0026,'through'], [121.51753,25.04625,'break']];
const BBOX = {W:121.20, E:122.08, S:24.53, N:25.15}, GW = 440, GH = 310, Z = 11;

function dec(s,p=6){let i=0,la=0,lo=0,o=[];const f=10**p;while(i<s.length){for(const k of[0,1]){let b,sh=0,r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5}while(b>=32);const d=r&1?~(r>>1):r>>1;if(k==0)la+=d;else lo+=d}o.push([lo/f,la/f])}return o}
async function valhalla(pts){ // FOSSGIS 伺服器一次最多 10 個點
  const body={locations:pts.map(p=>({lon:p[0],lat:p[1],type:p[2]})),costing:'motorcycle',costing_options:{motorcycle:{use_highways:0}},units:'kilometers'};
  return (await fetch('https://valhalla1.openstreetmap.de/route?json='+encodeURIComponent(JSON.stringify(body)))).json();}
const N=2**Z, tx=l=>(l+180)/360*N, ty=a=>{const r=a*Math.PI/180;return (1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*N};
async function dem(){const tiles={},x0=Math.floor(tx(BBOX.W)),x1=Math.floor(tx(BBOX.E)),y0=Math.floor(ty(BBOX.N)),y1=Math.floor(ty(BBOX.S));
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const bm=await createImageBitmap(await (await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`)).blob());
    const c=new OffscreenCanvas(256,256),g=c.getContext('2d');g.drawImage(bm,0,0);tiles[x+'_'+y]=g.getImageData(0,0,256,256).data}
  const elev=(lon,lat)=>{const fx=tx(lon)*256,fy=ty(lat)*256,px=Math.floor(fx),py=Math.floor(fy),ax=fx-px,ay=fy-py;
    const get=(X,Y)=>{const t=tiles[Math.floor(X/256)+'_'+Math.floor(Y/256)];if(!t)return 0;const i=((Y%256)*256+(X%256))*4;return t[i]*256+t[i+1]+t[i+2]/256-32768};
    return get(px,py)*(1-ax)*(1-ay)+get(px+1,py)*ax*(1-ay)+get(px,py+1)*(1-ax)*ay+get(px+1,py+1)*ax*ay};
  const g=new Int16Array(GW*GH);for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)g[j*GW+i]=Math.round(elev(BBOX.W+(BBOX.E-BBOX.W)*i/(GW-1),BBOX.N-(BBOX.N-BBOX.S)*j/(GH-1)));
  const u8=new Uint8Array(g.buffer);let bin='';for(let i=0;i<u8.length;i+=8192)bin+=String.fromCharCode(...u8.subarray(i,i+8192));
  return {grid:{w:GW,h:GH,...BBOX,b64:btoa(bin)},elev};}
async function overpass(pts){ // 路線兩側 500m 內的加油站、咖啡、餐廳、超商、觀景點
  const line=pts.filter((_,i)=>i%25===0).map(p=>p[1].toFixed(5)+','+p[0].toFixed(5)).join(',');
  const q=`[out:json][timeout:90];(nwr(around:500,${line})[amenity~"^(fuel|cafe|restaurant|fast_food)$"];nwr(around:500,${line})[shop~"^(convenience|bakery)$"];nwr(around:500,${line})[tourism~"^(viewpoint|attraction)$"];);out center tags;`;
  return (await (await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q)})).json()).elements;}
(async()=>{
  const v1=await valhalla(WAYPOINTS.slice(0,6)), v2=await valhalla(WAYPOINTS.slice(5));
  const legs=[...v1.trip.legs,...v2.trip.legs].map(l=>({km:l.summary.length,min:l.summary.time/60,pts:dec(l.shape),man:l.maneuvers.map(m=>({i:m.begin_shape_index,n:(m.street_names||[]).join('/'),km:m.length}))}));
  const {grid,elev}=await dem(); const all=legs.flatMap(l=>l.pts); const osm=await overpass(all);
  const keep=['name','name:en','amenity','shop','tourism','natural','ele','brand','opening_hours','cuisine','operator'];
  const out={legs:legs.map(l=>({...l,pts:l.pts.map(p=>[+p[0].toFixed(5),+p[1].toFixed(5),Math.round(elev(p[0],p[1]))])})),grid,
    osm:osm.map(e=>({id:e.type[0]+e.id,lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,t:Object.fromEntries(Object.entries(e.tags).filter(([k])=>keep.includes(k)))}))};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out)]));a.download='moto_route_data.json';a.click();
})();
