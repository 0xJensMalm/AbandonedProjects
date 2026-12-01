// Authored geography, reusable ink drawings. All detail remains vector at any zoom.
// Decoration uses its own fixed seed and never consumes simulation randomness.
const road = 'M165 870 L207 862 245 839 273 815 304 796 337 776 373 769 389 737 409 708 429 678 438 650 C450 597 395 560 424 509 S552 441 584 397 C550 350 569 280 625 245 S804 250 854 195';
const river = 'M745 -30 C691 55 758 100 687 164 S728 261 630 310 S565 378 601 430 C626 475 560 501 563 556 S542 627 503 654 C458 701 522 725 501 775 S436 838 466 883 S515 951 459 1050';
const lake = 'M610 365 C590 339 601 316 630 307 C651 295 665 281 687 288 C716 300 692 320 712 341 C724 360 706 376 712 402 C727 427 695 442 697 469 C676 493 659 520 629 514 C590 510 604 565 573 590 C553 611 560 640 524 657 C505 669 479 655 487 632 C491 610 525 600 531 570 C551 535 555 505 584 485 C607 469 587 445 604 420 C616 399 600 388 610 365Z';
let cached;
export function atlasMarkup() {
  if (cached) return cached;
  let seed=7341;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const symbols=`<defs><clipPath id="atlas-edge"><rect width="1536" height="1024"/></clipPath>
    <pattern id="atlas-grass" width="73" height="59" patternUnits="userSpaceOnUse"><path d="m9 24 4-2 5 1m32 23 2-4 2 3m-30 9 5-1m31-40 5-2" fill="none" stroke="#6f7755" stroke-width=".7" opacity=".33"/></pattern>
    <g id="atlas-pine" stroke="#414d39" stroke-width="1.1" stroke-linejoin="round"><path d="M0 3V-25"/><path d="m0-34-5 10 3-1-7 11 5-1-9 12Q0 2 12-3L4-15l4 1-6-10 3 1Z" fill="currentColor"/><path d="m0-27-1 23m1-16 5 7m-6 3-5 5" fill="none" opacity=".5"/></g>
    <g id="atlas-birch" stroke="#56543b" stroke-width="1.1"><path d="m0 3 1-21m-1 13-6-7m7 3 5-7" fill="none"/><path d="M-6-11C-15-9-15-20-10-21-16-29-4-35 0-29 7-36 15-27 10-23 18-17 8-10 4-13 0-8-4-8-6-11Z" fill="currentColor"/><path d="m-8-21 3-3m6 9 5-4" fill="none" opacity=".4"/></g>
    <g id="atlas-peak" stroke="#66694e" stroke-linejoin="round"><path d="M-47 7Q-28-9-19-27L-5-45 3-48 14-37Q24-11 48 7" fill="#cbd0ab" stroke-width="1.4"/><path d="m3-48 2 20 10 8 2 15 17 9-34-8-10-16Z" fill="#a3ad89" stroke="none"/><path d="m-19-27 14-18 8-3 11 11-7 4-7-6-6 11-4-5Z" fill="#eee8cf" stroke-width=".8"/><path d="m-31 22 5-10m5 6 7-12m14 5 4-13m18 19-5-10m-56 6 7-3m8-14 7-7m32 18-8-8" fill="none" stroke-width=".8"/></g>
    <g id="atlas-cabin" stroke="#514e38" stroke-width="1.3"><path d="M-11-3H10V9H-11Z" fill="#cfbf92"/><path d="m-15-3 13-11 16 11Z" fill="#8e6a4d"/><path d="M-2 9V1H3V9M-8 0h3v3h-3Z" fill="#545840"/></g>
  </defs>`;
  const trees=[];
  // Elliptical groves leave the first journey's corridor open.
  for(const [cx,cy,rx,ry,count] of [[170,520,160,245,150],[290,180,230,120,90],[880,510,145,220,180],[1120,805,290,155,210],[1250,280,240,180,160],[255,960,200,60,65]]) {
    for(let i=0;i<count;i++) {
      const a=rand()*Math.PI*2,d=Math.sqrt(rand()),x=cx+Math.cos(a)*rx*d,y=cy+Math.sin(a)*ry*d;
      if(x<25||x>1510||y<35||y>1000)continue;
      const birch=rand()>.64,s=.6+rand()*.65;
      trees.push({y,svg:`<use href="#atlas-${birch?'birch':'pine'}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})" style="color:${birch?['#b6ac65','#c0a15e','#bc8959'][i%3]:['#85926c','#758664','#9aa27a'][i%3]}"/>`});
    }
  }
  const peaks=[];
  for(const [cx,cy,n] of [[490,178,15],[940,168,16],[1224,538,13],[295,599,6]]) {
    for(let i=0;i<n;i++) {const x=cx+(rand()-.5)*250,y=cy+(rand()-.5)*135,s=.8+rand()*.8;peaks.push({y,svg:`<use href="#atlas-peak" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"/>`});}
  }
  const label=(x,y,text,size=24,rotate=0)=>`<text x="${x}" y="${y}" text-anchor="middle" transform="rotate(${rotate} ${x} ${y})" font-size="${size}">${text}</text>`;
  cached=`<g aria-hidden="true" pointer-events="none">${symbols}<g clip-path="url(#atlas-edge)">
    <rect width="1536" height="1024" fill="#d9d8b4"/>
    <path d="M0 390Q250 260 385 420T820 465T1536 285V1024H0Z" fill="#c8cda5" opacity=".55"/>
    <path d="M375 1024Q298 797 418 670T478 432T715 215L760 255Q505 447 540 571T462 828L565 1024Z" fill="#e5ddbc" opacity=".7"/>
    <rect width="1536" height="1024" fill="url(#atlas-grass)"/>
    <path d="${river}" fill="none" stroke="#535f50" stroke-width="24"/>
    <path d="${river}" fill="none" stroke="#81958a" stroke-width="19"/>
    <path d="M1536 635C1380 681 1352 787 1252 810S1092 875 1043 970L1020 1030" fill="none" stroke="#536353" stroke-width="17"/>
    <path d="M1536 635C1380 681 1352 787 1252 810S1092 875 1043 970L1020 1030" fill="none" stroke="#81958a" stroke-width="12"/>
    <path d="${lake}" fill="#81958a" stroke="#505f50" stroke-width="3"/>
    <path d="M631 344q15-8 28-4m-22 21 34-4m-27 32 36-2m-51 26 28 2m-14 30 29-2m-38 31 19-1" fill="none" stroke="#c1ceb5" stroke-width="1.4"/>
    ${[...trees,...peaks].sort((a,b)=>a.y-b.y).map(p=>p.svg).join('')}
    <path d="${road}" fill="none" stroke="#9d8c61" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${road}" fill="none" stroke="#eee2bc" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M425 510Q344 436 276 387T64 331M584 397Q747 335 837 379T1040 452" fill="none" stroke="#998a61" stroke-width="1.6" stroke-dasharray="5 4"/>
    <use href="#atlas-cabin" transform="translate(148 887)"/>
    <use href="#atlas-cabin" transform="translate(180 897) scale(.65)"/>
    <g fill="#4b5944" font-family="Georgia,serif" font-style="italic" letter-spacing="2">
      ${label(439,79,'The northern ridges',28,-5)}${label(1130,108,'Beyond the treeline',23,4)}
      ${label(663,552,'Storvatn',26,-8)}${label(1038,733,'Birch & pine',28,-5)}
      ${label(1250,941,'The eastern valleys',23)}${label(292,704,'Storvatn road',17,-40)}
      ${label(874,280,'Northward',18,-12)}
    </g>
    <g transform="translate(1400 90)" stroke="#62664c" fill="none"><path d="M0 8v85m-30-43h60M0 15l-10 35L0 42l10 8Z" fill="#73795b"/><circle cy="50" r="22"/><text y="0" text-anchor="middle" fill="#51583f" stroke="none" font-family="Georgia" font-size="18">N</text></g>
    <rect x="13" y="13" width="1510" height="998" fill="none" stroke="#75785b" stroke-width="2"/>
    <rect x="20" y="20" width="1496" height="984" fill="none" stroke="#75785b" stroke-width=".7"/>
  </g></g>`;
  return cached;
}
