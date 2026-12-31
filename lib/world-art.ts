import type { Placement, WorldObject } from "./protocol";
const art: Record<WorldObject, string> = {
 tree:'<path fill="#725341" d="M18 23h5v13h-5z"/><path fill="#4d876f" d="M8 13h5V8h5V3h8v5h5v5h4v12H8z"/><path fill="#72a887" d="M13 13h6V8h8v5h4v5H13z"/>',
 house:'<path fill="#e4b58a" d="M6 17h29v18H6z"/><path fill="#a55f56" d="M2 18v-4h5v-4h5V6h5V2h7v4h5v4h5v4h5v4z"/><path fill="#6d5351" d="M17 24h7v11h-7z"/><path fill="#fff1b5" d="M8 21h6v6H8zm19 0h5v6h-5z"/>',
 bench:'<path fill="#765a4d" d="M7 24h4v12H7zm22 0h4v12h-4z"/><path fill="#bf8965" d="M4 15h32v5H4zm0 8h32v5H4z"/>',
 rock:'<path fill="#777a8a" d="M4 29v-8h5v-6h6v-4h12v4h6v6h4v9z"/><path fill="#a5a5b4" d="M10 20v-5h6v-4h10v4h5v5z"/>',
 flower:'<path fill="#57876b" d="M18 19h4v16h-4zm-6 7h7v4h-7zm10-3h7v4h-7z"/><path fill="#db8d9b" d="M14 9h5V5h5v4h5v9h-5v4h-5v-4h-5z"/><path fill="#f7d889" d="M18 11h7v6h-7z"/>',
 creature:'<path fill="#9187bc" d="M8 16h4v-6h5v4h7v-4h5v6h4v15h-5v4H13v-4H8z"/><path fill="#302f42" d="M14 20h4v5h-4zm10 0h4v5h-4z"/><path fill="#f3b7a6" d="M18 28h6v2h-6z"/>'
};
export function worldSvg(placements: Placement[]) {
 const parts = placements.filter(p=>p.x>=0&&p.x<10&&p.y>=0&&p.y<6&&p.type in art).sort((a,b)=>a.y-b.y).map(p=>'<g transform="translate('+(20+p.x*44)+' '+(15+p.y*39)+')">'+art[p.type]+'</g>').join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 265" width="960" height="530" shape-rendering="crispEdges"><rect width="480" height="265" fill="#d9e5d0"/><path d="M0 190h480v75H0z" fill="#bed2b4"/>'+parts+'</svg>';
}
