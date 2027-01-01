import type { Placement, WorldObject } from "./protocol";
const art: Record<WorldObject, string> = {
 tree:'<path fill="#725341" d="M18 23h5v13h-5z"/><path fill="#4d876f" d="M8 13h5V8h5V3h8v5h5v5h4v12H8z"/><path fill="#72a887" d="M13 13h6V8h8v5h4v5H13z"/><path fill="#b1c992" d="M19 9h4v3h-4zm-8 9h5v3h-5z"/><path fill="#395f51" d="M8 23h27v3H8z"/><path fill="#99765a" d="M20 26h2v9h-2z"/>',
 house:'<path fill="#e4b58a" d="M6 17h29v18H6z"/><path fill="#a55f56" d="M2 18v-4h5v-4h5V6h5V2h7v4h5v4h5v4h5v4z"/><path fill="#6d5351" d="M17 24h7v11h-7z"/><path fill="#fff1b5" d="M8 21h6v6H8zm19 0h5v6h-5z"/><path fill="#a55f56" d="M27 3h4v8h-4z"/><path fill="#76514f" d="M2 16h37v3H2z"/><path fill="#b08066" d="M6 33h29v3H6z"/><path fill="#b08970" d="M11 21h1v6h-1zm18 0h1v6h-1z"/><path fill="#e1b66d" d="M21 29h2v2h-2z"/>',
 bench:'<path fill="#765a4d" d="M7 24h4v12H7zm22 0h4v12h-4z"/><path fill="#bf8965" d="M4 15h32v5H4zm0 8h32v5H4z"/>',
 rock:'<path fill="#777a8a" d="M4 29v-8h5v-6h6v-4h12v4h6v6h4v9z"/><path fill="#a5a5b4" d="M10 20v-5h6v-4h10v4h5v5z"/>',
 flower:'<path fill="#57876b" d="M18 19h4v16h-4zm-6 7h7v4h-7zm10-3h7v4h-7z"/><path fill="#db8d9b" d="M14 9h5V5h5v4h5v9h-5v4h-5v-4h-5z"/><path fill="#f7d889" d="M18 11h7v6h-7z"/>',
 creature:'<path fill="#9187bc" d="M8 16h4v-6h5v4h7v-4h5v6h4v15h-5v4H13v-4H8z"/><path fill="#302f42" d="M14 20h4v5h-4zm10 0h4v5h-4z"/><path fill="#f3b7a6" d="M18 28h6v2h-6z"/>',
 pond:'<path fill="#63969b" d="M3 17h5v-5h22v4h7v14h-5v5H8v-5H3z"/><path fill="#95d3c8" d="M8 17h22v3H8zm5 9h20v2H13z"/><path fill="#6e9a61" d="M29 12h6v6h-6z"/>',
 lantern:'<path fill="#775c47" d="M18 13h4v23h-4zM10 8h20v3H10z"/><path fill="#e5aa65" d="M13 11h14v14H13z"/><path fill="#fff0a3" d="M16 13h8v9h-8z"/><path fill="#5e5048" d="M11 24h18v3H11zM16 5h8v3h-8z"/>',
 mushroom:'<path fill="#eee0bb" d="M17 19h7v15h-7zM6 28h4v8H6z"/><path fill="#cb776c" d="M6 14h5V9h18v5h5v9H6zM2 25h12v5H2z"/><path fill="#fae8c3" d="M12 12h4v4h-4zm12 4h5v4h-5z"/>',
 path:'<path fill="#c0a584" d="M4 4h32v32H4z"/><path fill="#e0c4a0" d="M7 6h12v12H7zm14 0h12v12H21zM7 21h12v12H7zm14 0h12v12H21z"/>',
 campfire:'<path fill="#7a5843" d="M8 28h24v7H8zM13 25h14v12H13z"/><path fill="#da7753" d="M10 27V16h5V9h5V3h4v11h5v5h3v8z"/><path fill="#ffd780" d="M16 27V17h5v-6h3v9h4v7z"/>',
 fountain:'<path fill="#858c9e" d="M5 26h30v7h-5v4H10v-4H5z"/><path fill="#a8d8d5" d="M8 24h24v6H8zM18 5h4v17h-4zM10 12h8v3h-8zm12 0h8v3h-8z"/><path fill="#b3b6c4" d="M17 18h6v8h-6z"/>'
};
const names: Record<WorldObject,string> = {tree:"Tree",house:"Cottage",bench:"Bench",rock:"Boulder",flower:"Flowers",creature:"Little friend",pond:"Pond",lantern:"Lantern",mushroom:"Mushrooms",path:"Path",campfire:"Campfire",fountain:"Fountain"};
export const objectName = (type: WorldObject) => names[type];
const shadow = '<ellipse cx="20" cy="35" rx="15" ry="3" fill="#31483a" opacity=".20"/>';
export function objectSvg(type: WorldObject) {
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" shape-rendering="crispEdges">'+shadow+art[type]+'</svg>';
}
const themes = [
 {name:"Mossy meadow",base:"#c6d9ad",alt:"#cbdcb7",edge:"#afc49a",detail:"#9fb884",flower:"#f5e6a7"},
 {name:"Lavender clearing",base:"#cccedd",alt:"#d6d4e1",edge:"#b5b9ce",detail:"#afb8cb",flower:"#faf0c9"},
 {name:"Autumn orchard",base:"#e6cf9f",alt:"#ead8b0",edge:"#cbb78e",detail:"#d0bb82",flower:"#c98e71"},
 {name:"Seaside garden",base:"#c1dcd2",alt:"#c9e0d6",edge:"#9ebcb3",detail:"#a4c8b5",flower:"#f7e8c1"}
];
const hash = (seed:string) => [...seed].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,0);
export const worldTheme = (seed:string) => themes[hash(seed)%themes.length].name;
export function worldSvg(placements: Placement[], seed = "") {
 const theme = themes[hash(seed)%themes.length];
 const terrain = Array.from({length:60},(_,i)=>{
  const x=i%10*48,y=Math.floor(i/10)*44,n=hash(seed+":"+i);
  return '<rect x="'+x+'" y="'+y+'" width="48" height="44" fill="'+((i+Math.floor(i/10))%2?theme.alt:theme.base)+'"/><path fill="'+theme.detail+'" opacity=".65" d="M'+(x+4+n%12)+' '+(y+34+n%4)+'h2v-4h2v2h3v2h-3v2h-4z"/>'+ (n%4===0?'<rect x="'+(x+35)+'" y="'+(y+7)+'" width="2" height="2" fill="'+theme.flower+'"/>':'');
 }).join('');
 const parts = placements.filter(p=>Number.isInteger(p.x)&&p.x>=0&&p.x<10&&Number.isInteger(p.y)&&p.y>=0&&p.y<6&&Object.hasOwn(art,p.type)).sort((a,b)=>a.y-b.y).map(p=>'<g transform="translate('+(4+p.x*48)+' '+(2+p.y*44)+')">'+shadow+art[p.type]+'</g>').join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 264" width="960" height="528" shape-rendering="crispEdges">'+terrain+parts+'<rect x="1" y="1" width="478" height="262" fill="none" stroke="'+theme.edge+'" stroke-width="2"/></svg>';
}
