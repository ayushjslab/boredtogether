import type { Avatar } from "../lib/protocol";
const colors: Record<Avatar, [string,string,string]> = {
 peach:["#f5a789","#bb645b","#ffe2ad"], mint:["#8ec6a2","#4e846d","#e2f1b6"],
 lilac:["#b9a5e1","#7767ad","#f2d8f8"], sky:["#8fbde0","#5279a9","#d9edff"],
 gold:["#e7b965","#ac7947","#fff0ad"], rose:["#df9ab5","#a35c83","#ffe0e8"]
};
export function PixelAvatar({avatar="peach",size=36}: {avatar?: Avatar; size?: number}) {
 const [main,shade,light]=colors[avatar] || colors.peach;
 return <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true">
  <path fill="#30273e" d="M10 2h12v2h4v4h2v14h-3v5h-4v3H10v-3H6v-5H4V9h3V5h3z"/>
  <path fill={shade} d="M8 11h18v11h-3v4H9v-4H6v-7h2z"/>
  <path fill={main} d="M9 8h15v4h3v8h-4v4H10v-3H7v-8h2z"/>
  <path fill={light} d="M10 8h12v3H10zm-2 4h4v3H8z"/>
  <path fill="#30273e" d="M11 14h3v4h-3zm9 0h3v4h-3zm-5 6h5v2h-5z"/>
  <path fill="#fff4da" d="M11 14h1v1h-1zm9 0h1v1h-1z"/>
  <path fill={shade} d="M8 26h4v3h-2v2H6v-3h2zm13 0h4v2h3v3h-7z"/>
 </svg>;
}
export function BrandMark({size=32}: {size?:number}) {
 return <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true">
 <path fill="#362b46" d="M7 2h18v3h4v4h2v15h-3v5h-5v2H8v-3H4v-5H2V10h3V5h2z"/>
 <path fill="#e9b375" d="M8 6h15v2h4v14h-3v4H9v-3H6V11h2z"/>
 <path fill="#362b46" d="M10 12h3v5h-3zm9 0h3v5h-3zm-7 8h8v2h-8z"/>
 </svg>;
}
