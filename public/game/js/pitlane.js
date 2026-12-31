const shapes={
  mark:'M3 2h12a10 10 0 0 1 0 20H0l3-5h12a5 5 0 0 0 0-10H0zM4 10h11a2 2 0 0 1 0 4H1z',
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 3q5 0 5 7',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  helmet:'M4 20h15l2-5h-8l-3-5h10A9 9 0 0 0 3 14v4zM6 13h1',
  flag:'M4 22V3q4-2 8 0t9 0v11q-5 2-9 0t-8 0M4 8.5q4-2 8 0t9 0M9 2.5V13m6-9v10',
  gear:'M10 2h4l.65 2.1 2.1 1.25 2.3-.46 2 3.5-1.55 1.74v3.6L21 15.6l-2 3.5-2.3-.46-2.1 1.25L14 22h-4l-.65-2.1-2.1-1.25-2.3.46-2-3.5 1.55-1.74v-3.6L3 8.4l2-3.5 2.3.46 2.1-1.25zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9c0-4.2 7-4 6.4.3-.3 2-3.4 2.1-3.4 4.4m0 3.5h.01',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  next:'m9 5 7 7-7 7',prev:'m15 5-7 7 7 7',x:'m5 5 14 14m-14 0L19 5',fast:'m2 5 6 7-6 7m7-14 6 7-6 7m7-14 6 7-6 7',
  lap:'M4 7h10a7 7 0 1 1-6.79 8.6M8 3 4 7l4 4M13 11v3l2 1',
  cars:'M4 19H2v-6l2-2 2-5h12l2 5 2 2v6h-2v-2H4zM4 11h16M6 14h2m8 0h2',
  gauge:'M3 18a10 10 0 1 1 18 0H3zm7-1 7-8-4 8',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  external:'M5 19 19 5M6 5h13v13',orbit:'M4 7q-6 3 0 7t16 0q6-4 0-7M8 13l3.6 4L8 21M10 7a2 2 0 1 1 4 0 2 2 0 0 1-4 0'
};
export function icons(){
 for(const target of document.querySelectorAll('[data-icon]')){
   const k=target.dataset.icon;
   target.innerHTML='<svg viewBox="0 0 26 24" aria-hidden="true" fill="'+(k==='mark'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='mark'?0:1.85)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>';
 }
}
export const classNames=[
  'Track supercar','Hypercar','Grand tourer','Carbon hypercar','Italian supercar',
  'Grand tourer','Sport saloon','V8 fastback','Rally hatch','Wedge GT',
  'JDM coupe','GT coupe','Rotary coupe','Muscle car','Light coupe',
  'Rally saloon','Roadster','Classic fastback','Vintage GT','80s icon'
];
export const weather=['Dawn','Highlands','Sunrise','Dusk','Volcanic','Desert','Snow','Midnight','Sunset','Daylight'];
export const two=i=>String(i).padStart(2,'0');