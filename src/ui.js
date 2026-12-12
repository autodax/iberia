// Iberia prototype UI v0.10
const UI_VERSION='0.10.10',$=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg',MAP_SIGNATURE=hash(JSON.stringify(MAP)).toString(16);
const SAVE_KEY='iberia-v09-save';
// The board picture (assets/board.jpeg, 3910x2760) is placed into map coordinates (cities use a 1521x1080 frame)
// by the transform on #boardImage, measured by matching it to the previous board. The frame is cropped to the picture.
const BOARD_FIT=[7.9,8.3,1511.9,1066.5];
// Track and research positions measured on the current board (centres of the printed symbols).
const RATE_POS=[[621.5,59],[675.5,59],[728.5,59.5],[781.5,59],[833.5,59],[886,58.5],[938.5,58]];
const OUT_POS=[[1395.5,342],[1456.5,386.5],[1396,433],[1457,477.5],[1396,523.5],[1457.5,568.5],[1396.5,614],[1457.5,659.5],[1396,707]];
// research markers sit on the microscope silhouettes below the disease circles: [centre x, top, bottom]
const RESEARCH_POS={red:[817,994.5,1043.5,3.25,1.75],blue:[893,996.5,1043.5,3,1],black:[965,995.5,1043.5,5.5,1.75],yellow:[1040,997.5,1043.5,4.75,1.25]};
const DISEASE_POS={red:[820,952],blue:[896,952],black:[970,952],yellow:[1045,952]};
// Printed city names (and port anchors) on assets/board.jpeg: [left, top, right, bottom] relative to each city, in map units.
// Pieces are placed to keep these clear.
const LABEL_OFF={"c0":[-68,-38,20,-22],"c1":[18,-28,100,2],"c2":[-90,-16,-30,6],"c3":[18,6,78,22],"c4":[16,-22,58,-6],"c5":[-86,6,-20,24],"c6":[-100,2,-26,20],"c7":[18,-2,80,14],"c8":[20,2,88,20],"c9":[-64,-38,8,-20],"c10":[20,-2,64,18],"c11":[-60,26,30,44],"c12":[-40,-38,22,-18],"c13":[14,-24,52,-8],"c14":[-46,-40,42,-20],"c15":[-62,12,-6,46],"c16":[4,-28,188,-10],"c17":[22,-10,92,8],"c18":[-24,20,30,46],"c19":[-12,-38,38,-20],"c20":[18,-8,96,10],"c21":[16,6,54,22],"c22":[26,-6,78,10],"c23":[-16,-34,30,-18],"c24":[-56,22,6,54],"c25":[-24,-34,26,-16],"c26":[24,-16,94,2],"c27":[28,-10,120,12],"c28":[28,6,118,26],"c29":[-60,-28,-4,-10],"c30":[-80,6,-28,24],"c31":[22,6,104,28],"c32":[-120,-36,-10,-2],"c33":[24,-2,86,14],"c34":[20,-2,104,16],"c35":[20,6,110,26],"c36":[-68,-32,-16,-14],"c37":[20,-24,108,-6],"c38":[-70,-34,-6,-16],"c39":[-90,-6,-28,12],"c40":[16,0,52,18],"c41":[-62,26,10,44],"c42":[20,-2,72,14],"c43":[22,-4,86,12],"c44":[-88,6,-20,26],"c45":[0,16,78,38],"c46":[-40,24,40,44],"c47":[16,2,110,24]};
let LAYOUT=null;
function layoutBase(){if(LAYOUT)return LAYOUT;let labels=[],dots=[];for(let c of MAP.cities){let o=LABEL_OFF[c.id];if(o)labels.push([c.x+o[0]-2,c.y+o[1]-2,c.x+o[2]+2,c.y+o[3]+2]);dots.push([c.x-14,c.y-14,c.x+14,c.y+14,c.id])}let rails=[];for(let e of MAP.connections){if(!C[e.a]||!C[e.b])continue;let A=C[e.a],B=C[e.b],n=Math.max(4,Math.ceil(Math.hypot(A.x-B.x,A.y-B.y)/5));for(let i=0;i<=n;i++)rails.push(edgePt(e.a,e.b,i/n))}return LAYOUT={labels,dots,rails,cache:{}}}
function ovl(a,b){let w=Math.min(a[2],b[2])-Math.max(a[0],b[0]),h=Math.min(a[3],b[3])-Math.max(a[1],b[1]);return w>0&&h>0?w*h:0}
function hit(r,list){let s=0;for(let b of list)s+=ovl(r,b);return s}
// choose the first candidate rectangle that covers the least printed text, then other cities, then other pieces
function pick(cands,w,h,extra=[],own=null,avoid=[],xs=null){let L=layoutBase(),best=null;cands.forEach(([x,y],i)=>{let r=[x,y,x+w,y+h],off=(x<26||x+w>1494||y<38||y+h>1046)?500:0,score=off+hit(r,L.labels)*6+hit(r,L.dots.filter(d=>d[4]!==own))*3+hit(r,extra)*2+hit(r,avoid)*12+(xs?xs(x,y):0)+Math.min(i,12)*3;if(!best||score<best.s)best={x,y,s:score}});return best}
// A cluster of cubes is a tight pyramid: 1 cube alone, 2 side by side, 3 as two on the bottom with one on top.
function cubeGroupW(n){return n<=1?19:n<=3?39:49}
// Cubes keep one fixed spot per city: each colour in a city has room for three cubes, and cubes fill those slots in order, so treating or adding a cube never moves the others. The layout only changes when a pawn arrives or leaves (or the city empties).
const stickyCols={};
function layColors(cid,view){let present=COLORS.filter(k=>view[cid][k]);if(!present.length){delete stickyCols[cid];return []}let np=pawnsAt(cid),st=stickyCols[cid];if(!st||st.np!==np)st=stickyCols[cid]={np,set:new Set(),cap:{}};present.forEach(k=>{st.set.add(k);st.cap[k]=Math.max(st.cap[k]||0,Math.min(view[cid][k]||0,4))});return COLORS.filter(k=>st.set.has(k))}
function layW(n){return n>3?49:n>=2?39:19}   // one cube is 19 wide, two or three 39, four 49
// Each colour at a city is its own group. A group's size is the most cubes it held since the pawns last changed, so treating cubes never changes it (and so never moves it).
function capOf(cid,k,view){layColors(cid,view);let st=stickyCols[cid];return Math.max(1,(st&&st.cap[k])||Math.min(view[cid][k]||0,4))}
function groupW(cid,k,view){return layW(capOf(cid,k,view))}
function groupH(cid,k,view){return capOf(cid,k,view)>=3?35:19}   // one row of cubes, two when a third sits on top
function cubePos(n,j,H){let b=H-19,t=H-35;if(n<=2)return [j*20,b];return [[0,b],[20,b],[10,t],[30,t]][Math.min(j,3)]}
const CUBE_FIXED={c16:[16,-1]};   // cities whose cubes always sit at a set spot beside the city (San Sebastián: just below its name, clear of the infection-rate numbers)
function groupOrigin(cid,k0,view){let cols=layColors(cid,view),c=C[cid],W=groupW(cid,k0,view),H=groupH(cid,k0,view);if(CUBE_FIXED[cid]){let x=c.x+CUBE_FIXED[cid][0],oy=c.y+CUBE_FIXED[cid][1],HB=Math.max(...cols.map(q=>groupH(cid,q,view)));for(let q of cols){if(q===k0)break;x+=groupW(cid,q,view)+3}return [x,oy+HB-H]}let np=pawnsAt(cid),L=layoutBase(),eng=[];for(let q of state.players)if(q.city2&&q.city){let [ex,ey]=pawnPos(state.players.indexOf(q),state);if(Math.hypot(ex-c.x,ey-c.y)<150)eng.push([ex-26,ey-56,ex+26,ey+18])}let ci=MAP.cities.findIndex(k=>k.id===cid),nb=[];for(let o of MAP.cities){if(o.id===cid||MAP.cities.indexOf(o)>ci||Math.hypot(o.x-c.x,o.y-c.y)>150)continue;for(let kk of layColors(o.id,view)){let [ox,oy]=groupOrigin(o.id,kk,view);nb.push([ox-3,oy-3,ox+groupW(o.id,kk,view)+3,oy+groupH(o.id,kk,view)+3])}}   // clusters of neighbouring cities keep out of each other's way
 let own=[];for(let q of cols){if(q===k0)break;let [ax,ay]=groupOrigin(cid,q,view);own.push([ax,ay,ax+groupW(cid,q,view),ay+groupH(cid,q,view)])}
 let avoid=eng.concat(nb,own),key=cid+':'+k0+':'+W+'x'+H+':'+np+':'+avoid.map(r=>r.map(Math.round)).join(';');if(L.cache[key])return L.cache[key];let pr=np?[pawnSpot(cid,np).r]:[];
 let x=c.x,y=c.y,cands=[[x+13,y-17],[x-13-W,y-17],[x-W/2,y+14],[x+9,y+10],[x-9-W,y+10],[x+13,y-30],[x-13-W,y-30],[x-W/2,y-62],[x+13,y+28],[x-13-W,y+28],[x-W/2,y+34]];
 if(eng.length)for(let r of [24,40,56])for(let a=0;a<8;a++)cands.push([Math.round(x-W/2+r*Math.cos(a*Math.PI/4)*1.4),Math.round(y-8+r*Math.sin(a*Math.PI/4))]);cands=cands.map(([a,b2])=>{b2-=13;let dx=a+W/2-x,dy=b2+25-y,d=Math.hypot(dx,dy)||1;return [Math.round(a+dx/d*4),Math.round(b2+dy/d*4)]});   // and a few units further from the city circle
    // the cube row sits 16 below the top of the pyramid box (it used to sit 3 below), so shift up to keep single cubes where they were
 for(let gx=-100;gx<=100;gx+=3)for(let gy=-80;gy<=80;gy+=3)if(Math.hypot(gx-W/2,gy)<110)cands.push([Math.round(x-W/2+gx),Math.round(y-H/2+gy)]);
 let mk=MARK[cid]||[0,0],ccx=c.x+mk[0],ccy=c.y+mk[1],offs=[],wts=[],cxo=0;{let m=Math.min(capOf(cid,k0,view),4);for(let j=0;j<m;j++){let [qx,qy]=cubePos(m,j,H);offs.push([cxo+qx,qy]);wts.push([2.4,1.6,.9,.7][Math.min(j,3)])}   // every slot counts, so the spot never depends on how many cubes are there now
 }   // where every cube really sits inside its group
 let cubeRects=(bx,by)=>offs.map(([ox,oy])=>[bx+ox,by+oy,bx+ox+19,by+oy+19]),
 distTo=(bx,by,px,py)=>Math.min(...cubeRects(bx,by).map(([a,b2,c2,d2])=>Math.hypot(Math.max(a,Math.min(px,c2))-px,Math.max(b2,Math.min(py,d2))-py))),dist=(bx,by)=>Math.min(...cubeRects(bx,by).filter((r,k)=>wts[k]>0).map(([a,b2,c2,d2])=>Math.hypot(Math.max(a,Math.min(ccx,c2))-ccx,Math.max(b2,Math.min(ccy,d2))-ccy))),
 edist=(bx,by)=>Math.min(...cubeRects(bx,by).filter((r,k)=>!wts[k]).map(([a,b2,c2,d2])=>Math.hypot(Math.max(a,Math.min(ccx,c2))-ccx,Math.max(b2,Math.min(ccy,d2))-ccy)),99),
 others=MAP.cities.filter(o=>o.id!==cid&&Math.hypot(o.x-c.x,o.y-c.y)<190).map(o=>[o.x+(MARK[o.id]?MARK[o.id][0]:0),o.y+(MARK[o.id]?MARK[o.id][1]:0)]),
 nr=layoutBase().rails.filter(([px,py])=>Math.hypot(px-ccx,py-ccy)<19+Math.hypot(W,H)+70&&Math.hypot(px-ccx,py-ccy)>=19),
 onRail=(bx,by)=>{let n=0,rs=cubeRects(bx,by),hit=([a,b2,c2,d2],px,py)=>px>a-4&&px<c2+4&&py>b2-4&&py<d2+4;for(let [px,py] of nr){if(rs.some((r,i)=>wts[i]>0&&hit(r,px,py)))n++;else if(rs.some(r=>hit(r,px,py)))n+=.1}return n}   // a rail under a spot the turning group only passes through costs less,
 xs=(bx,by)=>{let d=dist(bx,by),far=0;for(let [px,py] of others)far+=Math.max(0,d+14-distTo(bx,by,px,py));let rs=cubeRects(bx,by),stray=0,nearer=0;rs.forEach(([a,b2,c2,d2],ri)=>{let mx=(a+c2)/2,my=(b2+d2)/2,dm=Math.hypot(mx-ccx,my-ccy);stray+=Math.max(0,dm-30)*wts[ri]/1.5;for(let [px,py] of others)if(Math.hypot(mx-px,my-py)<dm+6)nearer++});let lab=0,LB=layoutBase().labels;for(let [a,b2,c2,d2] of rs)for(let [la,lb,lc,ld] of LB){let gx=Math.max(la-c2,a-lc,0),gy=Math.max(lb-d2,b2-ld,0),g=Math.hypot(gx,gy);if(g<9)lab+=9-g}let adj=0;if(own.length){let gb=[bx,by,bx+W,by+H],gm=Math.min(...own.map(([a,b2,c2,d2])=>Math.hypot(Math.max(a-gb[2],gb[0]-c2,0),Math.max(b2-gb[3],gb[1]-d2,0))));adj=Math.max(0,gm-5)*1.2}return adj+lab*30+Math.max(0,12-edist(bx,by))*50+Math.max(0,19-d)*50+onRail(bx,by)*24+Math.max(0,d-18)*3+far*8+stray*2.5+nearer*45};   // keep every cube nearer its own city than a neighbour's   // cubes keep off the city circle and its ring, off the tracks, and as close as the text allows
 let b=pick(cands,W,H,pr,cid,avoid,xs);return L.cache[key]=[b.x,b.y]}
function hospitalOrigin(cid,n,extra){let c=C[cid],x=c.x,y=c.y,W=30*n,H=30;let cands=[[x-35,y-8],[x+5,y-8],[x-W/2,y+12],[x-14-W,y-15],[x+14,y-15],[x-35,y-48],[x+5,y-48],[x-W/2,y+30]];cands=cands.map(([a,b2])=>{let dx=a+W/2-x,dy=b2+H/2-y,d=Math.hypot(dx,dy)||1;return [Math.round(a+dx/d*7),Math.round(b2+dy/d*7)]});   // a little further from the city circle
 let b=pick(cands,W,H,extra,cid);return [b.x,b.y]}
function pawnSpot(cid,n){let L=layoutBase(),key='p:'+cid+':'+n;if(L.cache[key])return L.cache[key];let c=C[cid],W=20*(n-1)+30,best=null;
 let mine=MAP.connections.filter(e=>(e.a===cid||e.b===cid)&&C[e.a]&&C[e.b]).map(e=>{let o=e.a===cid?e.b:e.a,len=Math.hypot(C[o].x-c.x,C[o].y-c.y),n=Math.max(4,Math.ceil(len/4)),pts=[];for(let i=0;i<=n;i++){let p=edgePt(cid,o,i/n);if(Math.hypot(p[0]-c.x,p[1]-c.y)>16&&Math.hypot(p[0]-C[o].x,p[1]-C[o].y)>16)pts.push(p)}return {pts,step:len/n}});
 // a pawn standing on a short railroad leaves too little of it to click: only then move the pawn aside
 let onRail=r=>{let pen=0;for(let m of mine){let free=m.pts.filter(([px,py])=>!(px>r[0]-6&&px<r[2]+6&&py>r[1]-4&&py<r[3]+4)).length*m.step;if(free<45)pen+=45-free}return pen};
 let tryAt=dxs=>{for(let dy of [0,12,22])for(let dx of dxs){let r=[c.x+dx-W/2,c.y-4+dy-42,c.x+dx+W/2,c.y-4+dy+3],rp=onRail(r),s=hit(r,L.labels)*6+hit(r,L.dots.filter(d=>d[4]!==cid))*3+rp*12+Math.abs(dx)*8+dy*5;if(!best||s<best.s)best={dx,dy,s,r,rp}}};
 tryAt([0,10,-10,18,-18]);if(best.rp>0)tryAt([26,-26]);return L.cache[key]=best}
function pawnsAt(cid){return state.players.filter(q=>q.city===cid&&!q.city2).length}
const WATER_HIT=30;   // radius of the clickable spot in the middle of a region for a quick purification token
// Clicking the map anywhere outside the shaded regions cancels a region choice (instead of needing the Cancel button)
function regionClickAway(e){if(e.target.closest&&e.target.closest('[data-regpick]'))return;
 if(['purify','agronomist'].includes(mode)&&!busy){mode='';selectedCards=[];render();return}
 if(mapPick&&mapPick.kind==='region'&&!mapPick.ev&&performance.now()-(mapPick.opened||0)>400){let d=$('choiceDialog');if(d&&d.open){if(!d.classList.contains('noCancel'))$('choiceCancel').click()}else if(mapPick.canCancel)mapPick.pick(null)}}
function regionCenter(r){let pts=r.boundary_cities.map(k=>[C[k].x,C[k].y]),A=0,cx=0,cy=0;for(let i=0;i<pts.length;i++){let [x1,y1]=pts[i],[x2,y2]=pts[(i+1)%pts.length],f=x1*y2-x2*y1;A+=f;cx+=(x1+x2)*f;cy+=(y1+y2)*f}if(Math.abs(A)<1e-6)return [pts.reduce((a,q)=>a+q[0],0)/pts.length,pts.reduce((a,q)=>a+q[1],0)/pts.length];return [cx/(3*A),cy/(3*A)]}
// Purification tokens sit as near the middle of their region as possible; only city dots (strongly), the prevention token and, lightly, city-name labels push them aside.
function waterSpot(x,y,w,extra){let L=layoutBase(),best=null;for(let dy=-36;dy<=36;dy+=3)for(let dx=-36;dx<=36;dx+=3){let r=[x+dx-w/2,y+dy-w/2,x+dx+w/2,y+dy+w/2],sc=Math.hypot(dx,dy)*2+hit(r,L.labels)*.05+hit(r,L.dots)*.2+hit(r,extra)*.2;if(!best||sc<best.s)best={x:x+dx,y:y+dy,s:sc}}return [best.x,best.y]}
// Exact hand-tuned placement for purification (w) and prevention (p) tokens in each of the 34 regions.
const REGION_SPOTS={"r01":{w:[297,217],p:[349,210]},"r02":{w:[707,214],p:[750,214]},"r03":{w:[584,247],p:[627,247]},"r04":{w:[477,310],p:[497,235]},"r05":{w:[172,276],p:[216,283]},"r06":{w:[784,295],p:[821,314]},"r07":{w:[743,358],p:[694,353]},"r08":{w:[1005,351],p:[1054,360]},"r09":{w:[365,359],p:[302,335]},"r10":{w:[184,394],p:[159,358]},"r11":{w:[613,419],p:[646,445]},"r12":{w:[900,452],p:[952,433]},"r13":{w:[489,449],p:[520,474]},"r14":{w:[741,492],p:[804,457]},"r15":{w:[270,493],p:[310,517]},"r16":{w:[983,576],p:[1094,498]},"r17":{w:[443,530],p:[491,540]},"r18":{w:[869,575],p:[919,525]},"r19":{w:[167,587],p:[170,534]},"r20":{w:[573,633],p:[557,585]},"r21":{w:[697,639],p:[647,622]},"r22":{w:[812,645],p:[775,618]},"r23":{w:[448,670],p:[499,662]},"r24":{w:[213,663],p:[264,649]},"r25":{w:[844,756],p:[810,729]},"r26":{w:[436,746],p:[477,762]},"r27":{w:[597,749],p:[647,739]},"r28":{w:[327,806],p:[368,819]},"r29":{w:[188,813],p:[210,847]},"r30":{w:[703,821],p:[757,827]},"r31":{w:[544,854],p:[579,880]},"r32":{w:[483,910],p:[471,867]},"r33":{w:[597,938],p:[650,928]},"r34":{w:[434,965],p:[404,934]}};
function regionSpots(r,n,forceP){let sp=REGION_SPOTS[r.id],hasP=forceP||state.prevention===r.id,sw=n>0?42+(Math.min(n,8)-1)*8:0;if(sp)return {w:n>0?sp.w:null,p:hasP?sp.p:null,sw};let rc=regionCenter(r),gap=2,W=sw+(n>0&&hasP?gap:0)+(hasP?40:0),L=layoutBase(),best=null;
 for(let dy=-36;dy<=36;dy+=3)for(let dx=-36;dx<=36;dx+=3){let h=Math.max(n>0?sw:0,hasP?40:0),b=[rc[0]+dx-W/2,rc[1]+dy-h/2,rc[0]+dx+W/2,rc[1]+dy+h/2],sc=Math.hypot(dx,dy)*2+hit(b,L.labels)*.05+hit(b,L.dots)*.2;if(!best||sc<best.s)best={x:rc[0]+dx,y:rc[1]+dy,s:sc}}
 let left=best.x-W/2,oy=r.id==='r03'?-8:0;return {w:n>0?[left+sw/2,best.y+oy]:null,p:hasP?[best.x+W/2-20,best.y+oy]:null,sw}}
function tokenSpot(x,y,w,h,extra){let cands=[[0,0]];for(let r of [14,26,38,50])for(let a=0;a<8;a++)cands.push([Math.round(r*Math.cos(a*Math.PI/4)),Math.round(r*Math.sin(a*Math.PI/4))]);let b=pick(cands.map(([dx,dy])=>[x+dx-w/2,y+dy-h/2]),w,h,extra);return [b.x+w/2,b.y+h/2]}
// Some printed connections are curved on the board picture: CURVE gives how far (in map pixels) each bulges at its middle.
const CURVE={'c27|c25':-14,'c28|c27':-11,'c31|c28':-14,'c37|c22':16,'c35|c46':29,'c45|c47':19,'c12|c14':24,'c15|c16':-6,'c31|c32':-6,'c24|c25':15};
function curveH(p,q){let h=CURVE[p+'|'+q];if(h!=null)return h;h=CURVE[q+'|'+p];return h==null?0:-h}
// The railroad token and the Civil Engineer sit in the middle of the line, turned along it.
// Railroad token positions measured on the printed board lines (x, y, angle); other connections use the middle of the drawn line.
const RAIL_SNAP={"c5|c9":[132,582.5,99.3],"c11|c9":[148,822.5,68.2],"c0|c1":[153.3,196.3,89.4],"c1|c2":[139.2,270.0,108.0],"c2|c5":[137.5,375.3,82.0],"c41|c42":[346.0,894.3,172.4],"c42|c44":[376.5,936.8,106.5],"c14|c15":[627.7,168.1,18.5],"c15|c16":[719.2,167.0,-21.8],"c16|c17":[775.5,194.0,84.8],"c17|c23":[839.7,277.2,31.2],"c1|c3":[219.7,258.3,23.9],"c13|c3":[356.4,279.5,172.2],"c12|c13":[422.0,206.4,-93.8],"c2|c3":[209.4,307.6,-8.7],"c2|c4":[190.6,350.6,29.7],"c4|c5":[199.7,415.1,155.2],"c4|c6":[334.0,427.5,27.0],"c13|c6":[421.3,367.1,-87.9],"c7|c9":[163.0,640.7,127.5],"c10|c9":[154.7,742.5,10.6],"c10|c38":[257.4,734.5,155.0],"c38|c8":[326.8,679.6,-54.9],"c20|c6":[460.9,426.5,-43.3],"c14|c20":[544.9,272.0,-70.5],"c19|c20":[552.4,345.2,-41.1],"c18|c19":[646.7,295.5,-12.1],"c15|c18":[681.9,236.0,-105.9],"c17|c18":[738.4,263.3,-25.3],"c18|c26":[774.4,333.1,31.5],"c23|c26":[873.5,347.9,-58.7],"c19|c21":[640.3,350.1,45.5],"c21|c26":[768.5,388.4,-4.4],"c22|c30":[668.7,552.0,16.8],"c29|c30":[784.9,556.5,-19.8],"c26|c29":[841.2,462.5,-81.8],"c22|c26":[724.3,455.1,-29.6],"c22|c37":[607.1,614.2,-82.7],"c36|c37":[537.8,643.5,54.8],"c37|c38":[437.1,706.8,176.0],"c10|c41":[258.0,826.1,58.7],"c38|c39":[398.1,770.3,28.9],"c39|c42":[442.5,856.6,149.7],"c37|c39":[536.6,761.3,121.5],"c39|c40":[552.5,813.3,-13.3],"c40|c43":[615.9,841.4,76.0],"c43|c45":[575.7,922.2,140.7],"c39|c45":[512.9,893.9,-103.9],"c42|c45":[457.0,928.4,28.0],"c43|c46":[667.1,914.7,-142.1],"c33|c40":[686.6,748.2,-33.5],"c30|c33":[751.9,635.2,-101.4],"c30|c31":[817.4,607.1,22.6],"c31|c33":[831.0,667.7,157.1],"c33|c37":[670.0,696.8,179.5],"c33|c35":[802.0,776.7,64.7],"c35|c46":[758.7,880.2,142.3],"c34|c35":[858.5,811.5,118.3],"c31|c34":[890.7,700.4,-87.2],"c28|c31":[935.6,538.0,-60.7],"c27|c28":[1059.9,423.6,-16.4],"c25|c27":[1151.2,369.4,-51.6],"c26|c27":[990.6,397.2,6.1],"c28|c29":[912.9,496.3,151.4],"c5|c7":[183.8,496.9,53.6],"c6|c8":[385.5,555.1,109.1],"c22|c6":[505.3,499.1,-161.3],"c7|c8":[287.6,598.2,34.6],"c36|c8":[426.9,618.1,161.5],"c20|c22":[549.2,455.8,57.1],"c22|c36":[550.5,560.0,146.4],"c45|c46":[619.5,954.2,-1.4],"c12|c14":[499,179.6,0]};
const RAIL_TRACK_SNAP={...RAIL_SNAP,"c12|c14":[499,183.5,0],"c11|c41":[237,902.5,-8.7]};
delete RAIL_TRACK_SNAP["c14|c15"];
const RAIL_CUBIC_CTRL={"c22|c37":[618,572,609,660]};
function railCubic(p,q){let c=RAIL_CUBIC_CTRL[p+'|'+q];if(c)return c;c=RAIL_CUBIC_CTRL[q+'|'+p];return c?[c[2],c[3],c[0],c[1]]:null}
function edgeCtrl(p,q){let A=C[p],B=C[q],s=RAIL_TRACK_SNAP[edgeKey(p,q)];if(s)return [2*s[0]-(A.x+B.x)/2,2*s[1]-(A.y+B.y)/2];let d=Math.hypot(B.x-A.x,B.y-A.y)||1,h=curveH(p,q);return [(A.x+B.x)/2-(B.y-A.y)/d*2*h,(A.y+B.y)/2+(B.x-A.x)/d*2*h]}
function edgePt(p,q,u){let A=C[p],B=C[q],cub=railCubic(p,q);if(cub){let v=1-u;return [v*v*v*A.x+3*v*v*u*cub[0]+3*v*u*u*cub[2]+u*u*u*B.x,v*v*v*A.y+3*v*v*u*cub[1]+3*v*u*u*cub[3]+u*u*u*B.y]}let [cx,cy]=edgeCtrl(p,q),a=(1-u)*(1-u),b=2*(1-u)*u,c=u*u;return [a*A.x+b*cx+c*B.x,a*A.y+b*cy+c*B.y]}
function edgeD(p,q){let A=C[p],B=C[q],cub=railCubic(p,q);if(cub)return `M${A.x} ${A.y} C${cub[0]} ${cub[1]} ${cub[2]} ${cub[3]} ${B.x} ${B.y}`;if(RAIL_TRACK_SNAP[edgeKey(p,q)]||curveH(p,q)){let [cx,cy]=edgeCtrl(p,q);return `M${A.x} ${A.y} Q${cx} ${cy} ${B.x} ${B.y}`}return `M${A.x} ${A.y} L${B.x} ${B.y}`}
function railSpot(p,q){let [x,y]=edgePt(p,q,.5),[x2,y2]=edgePt(p,q,.52),[x1,y1]=edgePt(p,q,.48),ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI,s=!railCubic(p,q)&&RAIL_TRACK_SNAP[edgeKey(p,q)];if(s){let d=((s[2]-ang+540)%360)-180;return [s[0],s[1],Math.abs(d)>90?s[2]+180:s[2]]}return [x,y,ang]}
const FOUNDED={c0:1208,c1:850,c2:-150,c3:-25,c4:-16,c5:-136,c6:-250,c7:-45,c8:-34,c9:-1000,c10:-59,c11:750,c12:-500,c13:-29,c14:-26,c15:1300,c16:1180,c17:-74,c18:1181,c19:884,c20:1072,c21:-133,c22:871,c23:-350,c24:1278,c25:-79,c26:-24,c27:-15,c28:-450,c29:1171,c30:784,c31:-138,c32:-123,c33:1100,c34:-324,c35:-227,c36:-300,c37:1255,c38:875,c39:-169,c40:-231,c41:-950,c42:-850,c43:-550,c44:-1104,c45:-750,c46:995,c47:1160};
function fmtYear(y){return y<0?'–'+(-y):String(y)}
function oldestCard(p){let cs=p.hand.filter(k=>C[k]);if(!cs.length)return null;return cs.reduce((a,b)=>FOUNDED[b]<FOUNDED[a]?b:a)}
function suggestFirst(){let best=null;state.players.forEach((p,i)=>{let k=oldestCard(p);if(k&&(best===null||FOUNDED[k]<best.y))best={i,k,y:FOUNDED[k]}});return best}
const PAWN={'sailor':'#2f6fb3','agronomist':'#3f8f3a','railwayman':'#2b2b2b','politician':'#e6c229','nurse':'#c0392b','scientist':'#ece4cf','rural_doctor':'#b0378f','civil_engineer':'#8c949e','palliative_nurse':'#b583c9','student':'#6a3a8a','time_traveler':'#d9621f','professor':'#d9992a'};
// Where each printed city circle really sits relative to its map coordinates (measured on assets/board.jpeg), so move markers sit on the circles
function curCity(){let q=state.players[state.active],c=q&&q.city&&C[q.city];return c?c.name:'City'}
const LABEL={carriage:'Carriage / boat',train:'Train',ship:'Ship',build:'Build railroad',treat:'Treat disease',hospital:'Build hospital',purify:'Purify water',agronomist:'Add water to adjacent region',research:'Research disease',share:'Share knowledge',get pgive(){return 'Give '+curCity()+' card'},get pswap(){return 'Swap '+curCity()+' card'},peek:'Look at top 3 cards',attract:'Attract cubes',htreat:'Treat all at hospital',ttswap:'Look & swap Infection card',profdraw:'Draw an Event card',stbuild:'Place held railroad',stwater:'Place held purification',sttreat:'Treat with held cube'};
const CITY_LABEL={"c0":[126.9,129.7,69,18],"c1":[218.9,212.0,114,30],"c2":[70.7,297.3,40,18],"c3":[329.3,305.1,62,18],"c4":[292.2,369.2,47,18],"c5":[75.5,453.2,47,18],"c6":[351.7,472.3,77,18],"c7":[284.6,555.2,62,18],"c8":[406.0,650.5,62,18],"c9":[61.3,697.1,54,18],"c10":[266.0,761.7,47,18],"c11":[154.8,953.9,77,18],"c12":[397.9,117.8,47,18],"c13":[456.3,247.6,40,18],"c14":[572.3,126.3,77,18],"c15":[640.6,213.1,99,30],"c16":[862.1,125.1,173,18],"c17":[838.6,238.9,69,18],"c18":[709.7,316.1,114,30],"c19":[619.6,274.7,54,18],"c20":[560.9,382.5,84,18],"c21":[719.4,406.9,47,18],"c22":[648.3,525.8,54,18],"c23":[899.8,279.4,54,18],"c24":[1053.7,307.1,114,30],"c25":[1187.3,312.9,54,18],"c26":[911.1,372.3,69,18],"c27":[1189.8,411.5,77,18],"c28":[1057.3,466.1,77,18],"c29":[791.1,519.5,54,18],"c30":[685.2,587.3,54,18],"c31":[948.3,652.6,69,18],"c32":[1056.1,599.9,114,30],"c33":[817.6,699.4,69,18],"c34":[945.8,773.1,69,18],"c35":[892.6,873.5,77,18],"c36":[458.2,567.2,54,18],"c37":[620.6,680.4,91,18],"c38":[257.6,689.7,62,18],"c39":[438.5,826.3,62,18],"c40":[640.9,809.8,40,18],"c41":[263.1,934.4,54,18],"c42":[435.4,889.6,62,18],"c43":[691.6,882.4,62,18],"c44":[305.1,995.6,47,18],"c45":[557.3,989.9,54,18],"c46":[708.6,981.2,62,18],"c47":[492.5,1037.8,77,18]};
const MARK={"c0":[-4.4,0.5],"c1":[-1.0,0.4],"c2":[-2.5,1.4],"c3":[-0.4,2.3],"c4":[0.2,2.3],"c5":[-1.1,2.5],"c6":[0.1,3.1],"c7":[0.8,4.2],"c8":[2.5,0.3],"c9":[-0.2,0.8],"c10":[-1.7,2.3],"c11":[-1.4,1.4],"c12":[2.8,3.8],"c13":[0.1,3.1],"c14":[-0.2,3.4],"c15":[-1.7,1.1],"c16":[2.8,3.8],"c17":[-0.3,1.2],"c18":[0.8,-0.8],"c19":[-1.2,2.2],"c20":[-0.2,0.8],"c21":[-1.9,0.1],"c22":[-0.2,0.8],"c23":[-1.0,-0.2],"c24":[-0.9,2.1],"c25":[-0.4,1.9],"c26":[-0.5,-0.7],"c27":[-1.2,1.2],"c28":[2.1,3.0],"c29":[-1.0,-0.1],"c30":[-1.7,-1.1],"c31":[-1.4,2.6],"c32":[-1.4,1.0],"c33":[-1.5,2.5],"c34":[-2.0,2.5],"c35":[-0.2,-0.3],"c36":[-0.6,2.1],"c37":[-0.9,1.4],"c38":[0.8,0.6],"c39":[-0.6,0.2],"c40":[-2.5,0.6],"c41":[-2.0,1.8],"c42":[0.2,-0.4],"c43":[0.9,-0.1],"c44":[1.4,1.7],"c45":[-0.3,-1.0],"c46":[-1.6,-2.2],"c47":[-3.0,-1.0]};
const DISEASE={red:'#b0262a',blue:'#3059c8',yellow:'#f0bf0a',black:'#2a2828'};
const HOSP={red:'#b0262a',blue:'#3059c8',yellow:'#f0bf0a',black:'#2a2828'};
const REVEALS=new Set(['start','pick','draw','infect','epidemic','peek','ttswap','profdraw']);
function newSeed(){let a=new Uint32Array(2);try{crypto.getRandomValues(a)}catch(e){a[0]=Math.random()*2**32;a[1]=Date.now()}return a[0].toString(36)+a[1].toString(36).slice(0,3)}
const CORDER=['red','blue','black','yellow'];   // display order of colors (counters, hand, lists)
const BASE_ROLES=['sailor','agronomist','railwayman','politician','nurse','scientist','rural_doctor'];
// Tint role chips: the original game's roles vs the added ones (works for any role list that has data-v role keys).
function tintRoles(){document.querySelectorAll('.roleBox .choiceGroup .chip:not([data-t])').forEach(b=>{let v=b.dataset.v;if(!(v in ROLES))return;b.dataset.t=1;b.classList.add(BASE_ROLES.includes(v)?'roleBase':'roleExtra');if(!BASE_ROLES.includes(v))b.title='Added role (not in the original game)'})}
new MutationObserver(()=>{if(tintRoles.q)return;tintRoles.q=1;requestAnimationFrame(()=>{tintRoles.q=0;tintRoles()})}).observe(document.body,{childList:true,subtree:true});
function roleList(){let b=document.getElementById('baseRoles');return b&&b.checked?BASE_ROLES:Object.keys(ROLES)}
function leftOutRoles(){try{let a=JSON.parse(localStorage.getItem('iberiaLeaveOut')||'[]');return Array.isArray(a)?a.filter(k=>ROLES[k]):[]}catch(e){return []}}
function setLeftOut(a){try{localStorage.setItem('iberiaLeaveOut',JSON.stringify(a))}catch(e){}}
let lastRoles=[];
function shuffled(a){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function randRoles(){let all=roleList(),lo=leftOutRoles(),ok=all.filter(r=>!lo.includes(r));if(ok.length<5)ok=all.slice();let fresh=ok.filter(r=>!lastRoles.includes(r)),pick=shuffled(fresh).slice(0,5);if(pick.length<5)pick=pick.concat(shuffled(ok.filter(r=>!pick.includes(r))).slice(0,5-pick.length));return pick}
let avoidShapes={cities:[],polys:[]},holdActive=null,drawHide=new Map(),slideIn=new Map(),drawGap=new Map(),noSlide=new Set(),drawClose=new Map();
function shownActive(){return holdActive!=null?holdActive:state.active}
function releaseHold(){if(holdActive==null)return;if(fxCurrent||fxQueue.length||flyTarget){setTimeout(releaseHold,200);return}setTimeout(()=>{if(fxCurrent||fxQueue.length||flyTarget)return releaseHold();holdActive=null;render();flashActive()},1500)}
let state=initial(newSeed(),4,randRoles().slice(0,2)),history=[],commands=[],mode='',legal={},selectedCards=[],busy=false;
let sel={to:null,to2:'',color:'red',region:'r34',direction:'give',other:null,passenger:false,extra:'',swapTake:null};
const TYPES=['carriage','train','ship','build','treat','hospital','purify','agronomist','research','share','pgive','pswap','peek','attract','htreat','ttswap','profdraw','stbuild','stwater','sttreat'];
const FREEA=new Set(['stbuild','stwater','sttreat']);

/* ---------- local assets ---------- */
let ASSETS={},REPO={},REPO_STATUS='Loading graphics from the GitHub repo…';
const REPO_NAME='autodax/iberia',REPO_BRANCH='main';
// Repo graphics are the default: every file under assets/ in the GitHub repo is used by name.
// Top-level files map to tokens/<name> (board -> board/iberia); subfolders keep their path (pawns/pawn-nurse.png -> pawns/pawn-nurse).
function repoKey(rel){let k=norm(rel);if(!k.includes('/'))k=(k==='board'||k==='iberia')?'board/iberia':'tokens/'+k;return k}
function repoBase(){return location.protocol.startsWith('http')&&/github\.io$/.test(location.hostname)?'assets/':'https://raw.githubusercontent.com/'+REPO_NAME+'/'+REPO_BRANCH+'/assets/'}
async function loadRepoAssets(){let files=null;
 try{let r=await fetch('https://api.github.com/repos/'+REPO_NAME+'/git/trees/'+REPO_BRANCH+'?recursive=1',{cache:'no-store'});if(r.ok){let j=await r.json();files=j.tree.filter(t=>t.type==='blob'&&t.path.startsWith('assets/')).map(t=>t.path.slice(7))}}catch(e){}
 if(!files)files=typeof REPO_FILES!=='undefined'?REPO_FILES:[];
 files=files.filter(f=>/\.(png|jpe?g|webp|gif|svg|wav|mp3|ogg)$/i.test(f)&&!/^board\.[a-z]+$/i.test(f));   // the board picture is built into this file, so a cached copy from the repo can never replace it
 let base=repoBase(),found={};
 const LAZY=/^(city_cards|infection_cards|event_cards|role_cards|instruction_cards)\/|(^|\/)(city_back|infection_back|role_back|actions_card|epidemia_card)\./i;   // big card pictures load only when a card is shown
 await Promise.all(files.map(f=>new Promise(res=>{if(typeof EMBED!=='undefined'&&EMBED[repoKey(f)])return res();let url=base+f.split('/').map(encodeURIComponent).join('/');if(/^board\.[a-z]+$/i.test(f))url+='?v='+encodeURIComponent('__BUILD__');if(/\.(wav|mp3|ogg)$/i.test(f)||LAZY.test(f)){found[repoKey(f)]=url;return res()}let im=new Image();im.onload=()=>{found[repoKey(f)]=url;res()};im.onerror=()=>res();im.src=url})));
 REPO=found;let n=Object.keys(found).length;REPO_STATUS=n?n+' graphics loaded from the GitHub repo ('+REPO_NAME+'/assets).':'Could not reach the GitHub repo; using the copies built into this file.';
 if(!Object.keys(ASSETS).length){$('assetStatus').textContent=REPO_STATUS;let b=asset('board/iberia');$('boardImage').setAttribute('href',b||BOARD_SRC)}render()}
const BUILTIN={water:TOKENS.water,prevention:TOKENS.prevention,infection_rate:TOKENS.infection,outbreak:TOKENS.outbreak,railroad:TOKENS.rail};
function slug(t){return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function norm(path){return path.toLowerCase().replace(/\\/g,'/').replace(/^.*?iberia-assets\//,'').replace(/\.[a-z0-9]+$/,'').replace(/_/g,'-')}
function asset(key){let k=norm(key);return ASSETS[k]||(typeof EMBED!=='undefined'&&EMBED[k])||REPO[k]||null}
const ROLE_SLUG={scientist:['scientist','royal-academy-scientist'],rural_doctor:['rural-doctor'],sailor:['sailor'],agronomist:['agronomist'],railwayman:['railwayman'],politician:['politician'],nurse:['nurse']};
function roleAsset(prefix,role){for(let s of ROLE_SLUG[role]||[role]){let a=asset(prefix+s);if(a)return a}return null}
function tokenImg(name){return asset('tokens/'+name)||BUILTIN[name.replace('purification','water')]}
function railSupplyImg(){return tokenImg('railroad-transparent')||tokenImg('railroad')}
async function loadAssets(files){for(let u of Object.values(ASSETS))URL.revokeObjectURL(u);ASSETS={};let n=0;for(let f of files){if(!/\.(png|jpe?g|webp|gif|svg|wav|mp3|ogg)$/i.test(f.name))continue;let p=f.webkitRelativePath||f.name;ASSETS[norm(p)]=URL.createObjectURL(f);n++}
 let b=asset('board/iberia');$('boardImage').setAttribute('href',b||BOARD_SRC);$('assetStatus').textContent=n?n+' files loaded from your folder'+(b?' (including board image).':'.'):'No local files loaded. '+REPO_STATUS;render()}
const BOARD_SRC=document.getElementById('boardImage').getAttribute('href');
// Placed railroads replace the dark road line between the rails and outer timbers with a soft blend of the surrounding map.
let railPatchSrc='',railPatches=new Map(),railBoardImg=null;
function ensureRailBoard(){let b=$('boardImage'),src=b&&b.getAttribute('href')||'';if(!src||src===railPatchSrc)return;railPatchSrc=src;railPatches.clear();railBoardImg=null;let im=new Image();if(/^https?:/i.test(src))im.crossOrigin='anonymous';im.onload=()=>{if(railPatchSrc===src){railBoardImg=im;if(typeof state!=='undefined'&&state&&state.rails&&state.rails.length)paint()}};im.src=src}
// Set to false to revert to the single-token middle-of-the-line railroad style.
const RAIL_TRACK_MODE=true;
let railBoardPixels=null,railBoardPixSrc='',railCurvedPatches=new Map();
function ensureRailBoardPixels(){
  ensureRailBoard();
  if(!railBoardImg||!railBoardImg.naturalWidth)return null;
  if(railBoardPixels&&railBoardPixSrc===railPatchSrc)return railBoardPixels;
  try{
    let b=$('boardImage'),bw=+(b.getAttribute('width')||3910),bh=+(b.getAttribute('height')||2760),tm=(b.getAttribute('transform')||'').match(/matrix\(([^)]+)\)/),M=tm?tm[1].trim().split(/[\s,]+/).map(Number):[0.3869826,-0.0003860,0.0003860,0.3869826,6.782,8.266];
    let cv=document.createElement('canvas');cv.width=1522;cv.height=1080;
    let cx=cv.getContext('2d');cx.transform(M[0],M[1],M[2],M[3],M[4],M[5]);cx.drawImage(railBoardImg,0,0,bw,bh);
    railBoardPixels=cx.getImageData(0,0,1522,1080).data;railBoardPixSrc=railPatchSrc;railCurvedPatches.clear();
    return railBoardPixels;
  }catch(e){return null}
}
function railEdgeCtrl(p,q){return edgeCtrl(p,q)}
function railEdgePt(p,q,u){return edgePt(p,q,u)}
const regionPolyCache=new Map();
function regionPoly(r){
  if(regionPolyCache.has(r.id))return regionPolyCache.get(r.id);
  let bc=r.boundary_cities,pts=[];
  for(let i=0;i<bc.length;i++){
    let a=bc[i],b=bc[(i+1)%bc.length],A=C[a],B=C[b];
    if(!A||!B)continue;
    let m=railEdgePt(a,b,.5),dev=Math.hypot(m[0]-(A.x+B.x)/2,m[1]-(A.y+B.y)/2);
    let steps=dev>0.05||railCubic(a,b)?20:1;
    for(let s=0;s<steps;s++){
      let [x,y]=s===0?[A.x,A.y]:railEdgePt(a,b,s/steps);
      pts.push(x.toFixed(1)+','+y.toFixed(1));
    }
  }
  let res=pts.join(' ');
  regionPolyCache.set(r.id,res);
  return res;
}
function railEdgeGeom(k){
  let [a,b]=k.split('|');if(!C[a]||!C[b])return null;
  let M=160,pts=[],cum=[0];
  for(let i=0;i<=M;i++){let p=railEdgePt(a,b,i/M);pts.push(p);if(i>0)cum.push(cum[i-1]+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]))}
  let totalLen=cum[M],cityTrim=13.5,startD=cityTrim,endD=totalLen-cityTrim;
  if(endD<=startD)return null;
  let sampleAtDist=d=>{
    let i=1;while(i<M&&cum[i]<d)i++;
    let span=cum[i]-cum[i-1]||1,t=(d-cum[i-1])/span;
    let x=pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t,y=pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t;
    let p0=pts[Math.max(0,i-2)],p1=pts[Math.min(M,i+1)],dx=p1[0]-p0[0],dy=p1[1]-p0[1],len=Math.hypot(dx,dy)||1;
    return {x,y,tx:dx/len,ty:dy/len,nx:-dy/len,ny:dx/len};
  };
  let usable=endD-startD,pathPts=[],S=Math.max(24,Math.ceil(usable/3));
  for(let i=0;i<=S;i++)pathPts.push(sampleAtDist(startD+usable*(i/S)));
  return {a,b,key:edgeKey(a,b),startD,endD,usable,pathPts,sampleAtDist};
}
function railSampleTerrain(px,x,y){
  let ix=Math.max(0,Math.min(1521,Math.round(x))),iy=Math.max(0,Math.min(1079,Math.round(y))),i=(iy*1522+ix)*4;
  return [px[i],px[i+1],px[i+2]];
}
function railBandTerrain(px,pathPts,idx,side){
  let r=0,g=0,b=0,wsum=0;
  for(let di=-3;di<=3;di++){
    let k=Math.max(0,Math.min(pathPts.length-1,idx+di)),s=pathPts[k],wt=1-Math.abs(di)/4;
    for(let off=5.5;off<=10.5;off+=2.5){let [tr,tg,tb]=railSampleTerrain(px,s.x+s.nx*off*side,s.y+s.ny*off*side);r+=tr*wt;g+=tg*wt;b+=tb*wt;wsum+=wt}
  }
  return [Math.round(r/wsum),Math.round(g/wsum),Math.round(b/wsum)];
}
function railCurvedPatch(key,pathPts){
  let px=ensureRailBoardPixels();if(!px)return null;
  if(railCurvedPatches.has(key))return railCurvedPatches.get(key);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(let s of pathPts){if(s.x<minX)minX=s.x;if(s.y<minY)minY=s.y;if(s.x>maxX)maxX=s.x;if(s.y>maxY)maxY=s.y}
  let pad=10;minX=Math.floor(minX-pad);minY=Math.floor(minY-pad);
  let w=Math.ceil(maxX+pad)-minX,h=Math.ceil(maxY+pad)-minY,scale=2;
  let cv=document.createElement('canvas');cv.width=w*scale;cv.height=h*scale;
  let ctx=cv.getContext('2d');ctx.scale(scale,scale);ctx.translate(-minX,-minY);
  let halfMask=4.3;
  for(let i=0;i<pathPts.length-1;i++){
    let s0=pathPts[i],s1=pathPts[i+1],mx=(s0.x+s1.x)/2,my=(s0.y+s1.y)/2,nx=(s0.nx+s1.nx)/2,ny=(s0.ny+s1.ny)/2;
    let top=railBandTerrain(px,pathPts,i,1),bot=railBandTerrain(px,pathPts,i,-1);
    let grad=ctx.createLinearGradient(mx+nx*halfMask,my+ny*halfMask,mx-nx*halfMask,my-ny*halfMask);
    grad.addColorStop(0,`rgba(${top[0]},${top[1]},${top[2]},0)`);
    grad.addColorStop(0.24,`rgba(${top[0]},${top[1]},${top[2]},1)`);
    grad.addColorStop(0.76,`rgba(${bot[0]},${bot[1]},${bot[2]},1)`);
    grad.addColorStop(1,`rgba(${bot[0]},${bot[1]},${bot[2]},0)`);
    let dx=s1.x-s0.x,dy=s1.y-s0.y,dlen=Math.hypot(dx,dy)||1,ux=(dx/dlen)*0.45,uy=(dy/dlen)*0.45;
    ctx.fillStyle=grad;ctx.beginPath();
    ctx.moveTo(s0.x-ux+s0.nx*halfMask,s0.y-uy+s0.ny*halfMask);
    ctx.lineTo(s1.x+ux+s1.nx*halfMask,s1.y+uy+s1.ny*halfMask);
    ctx.lineTo(s1.x+ux-s1.nx*halfMask,s1.y+uy-s1.ny*halfMask);
    ctx.lineTo(s0.x-ux-s0.nx*halfMask,s0.y-uy-s0.ny*halfMask);
    ctx.closePath();ctx.fill();
  }
  let res={href:cv.toDataURL('image/png'),x:minX,y:minY,w,h};
  railCurvedPatches.set(key,res);
  return res;
}
function drawRailTrack(parent,geom){
  let {a,key,startD,endD,usable,pathPts,sampleAtDist}=geom;
  let trackW=11,railHalf=trackW*0.27,railThick=Math.max(0.75,trackW*0.085),tieW=Math.max(1.6,trackW*0.19),tieLen=trackW,tieStep=trackW*0.72;
  let patch=railCurvedPatch(key,pathPts);
  if(patch)svg('image',{href:patch.href,x:patch.x,y:patch.y,width:patch.w,height:patch.h},parent);
  let count=Math.max(3,Math.floor(usable/tieStep)),actualStep=usable/(count+0.4);
  for(let k=0;k<=count;k++){
    let d=startD+actualStep*(k+0.2);if(d<startD+1||d>endD-1)continue;
    let s=sampleAtDist(d),ang=Math.atan2(s.ty,s.tx)*180/Math.PI,hJ=(((k*73+a.charCodeAt(1)*19)%7)-3)*0.18;
    let tg=svg('g',{transform:`translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${ang.toFixed(2)})`},parent);
    svg('rect',{x:(-tieW/2).toFixed(2),y:(-tieLen/2+hJ).toFixed(2),width:tieW.toFixed(2),height:tieLen.toFixed(2),rx:'0.5',fill:'#96511e',stroke:'#2b190b','stroke-width':'0.35'},tg);
    svg('line',{x1:(-tieW*0.18).toFixed(2),y1:(-tieLen*0.42+hJ).toFixed(2),x2:(-tieW*0.18).toFixed(2),y2:(tieLen*0.42+hJ).toFixed(2),stroke:'#b97032','stroke-width':Math.max(0.5,tieW*0.22).toFixed(2)},tg);
  }
  for(let side of [-1,1]){
    let railPts=pathPts.map(s=>[s.x+s.nx*railHalf*side,s.y+s.ny*railHalf*side]);
    let rd='M'+railPts.map(p=>`${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L');
    svg('path',{d:rd,fill:'none',stroke:'#1e1915','stroke-width':(railThick+0.55).toFixed(2),'stroke-linecap':'round','stroke-linejoin':'round'},parent);
    svg('path',{d:rd,fill:'none',stroke:'#5a524a','stroke-width':railThick.toFixed(2),'stroke-linecap':'round','stroke-linejoin':'round'},parent);
  }
  for(let k=0;k<=count;k++){
    let d=startD+actualStep*(k+0.2);if(d<startD+1||d>endD-1)continue;
    let s=sampleAtDist(d);
    for(let side of [-1,1])svg('circle',{cx:(s.x+s.nx*railHalf*side).toFixed(2),cy:(s.y+s.ny*railHalf*side).toFixed(2),r:Math.max(0.4,railThick*0.45).toFixed(2),fill:'#181310'},parent);
  }
}
function railPatch(k,mx,my,ang){ensureRailBoard();if(railPatches.has(k))return railPatches.get(k);if(!railBoardImg||!railBoardImg.naturalWidth)return null;try{let b=$('boardImage'),bw=+(b.getAttribute('width')||3910),bh=+(b.getAttribute('height')||2760),tm=(b.getAttribute('transform')||'').match(/matrix\(([^)]+)\)/),M=tm?tm[1].trim().split(/[\s,]+/).map(Number):[0.3869826,-0.0003860,0.0003860,0.3869826,6.782,8.266];let W=68,H=20,rad=ang*Math.PI/180,tmp=document.createElement('canvas');tmp.width=W;tmp.height=56;let tc=tmp.getContext('2d');tc.save();tc.translate(W/2,28);tc.scale(W/33.2,2);tc.rotate(-rad);tc.translate(-mx,-my);tc.transform(M[0],M[1],M[2],M[3],M[4],M[5]);tc.drawImage(railBoardImg,0,0,bw,bh);tc.restore();let src=tc.getImageData(0,0,W,56).data,out=document.createElement('canvas');out.width=W;out.height=H;let oc=out.getContext('2d'),oi=oc.createImageData(W,H),od=oi.data,band=(px,y0,y1)=>{let r=0,g=0,bl=0,n=0;for(let dx=-5;dx<=5;dx++){let x=Math.max(0,Math.min(W-1,px+dx)),wx=1-Math.abs(dx)/6;for(let y=y0;y<=y1;y++){let i=(y*W+x)*4;r+=src[i]*wx;g+=src[i+1]*wx;bl+=src[i+2]*wx;n+=wx}}return [r/n,g/n,bl/n]};for(let x=0;x<W;x++){let top=band(x,6,15),bot=band(x,41,50);for(let y=0;y<H;y++){let t=y/(H-1),s=t*t*(3-2*t),i=(y*W+x)*4;od[i]=top[0]*(1-s)+bot[0]*s;od[i+1]=top[1]*(1-s)+bot[1]*s;od[i+2]=top[2]*(1-s)+bot[2]*s;od[i+3]=255}}oc.putImageData(oi,0,0);let uri=out.toDataURL('image/png');railPatches.set(k,uri);return uri}catch(e){return null}}
ensureRailBoard();
/* ---------- sounds (assets/sounds/*.mp3; a local folder or the repo can replace them) ---------- */
const SND_VOL={blocked:.9,move:.95,draw:.55,cube:.95,outbreak:1,epidemic:1,win:.95,lose:.95,turn:.9,water:.95,hospital:.95,choo:1,train:1,clank:1,research:.95,marker:1,heartbeat:1,chime:.85},SND_BOOST=2,SND_KEY='iberia-sound';
let sndCtx=null,sndBuf={},sndLast={},sndPrefs={on:false,vol:.7};try{Object.assign(sndPrefs,JSON.parse(localStorage.getItem(SND_KEY)||'{}'))}catch(e){}
const SND_REV='9';
function soundUrls(name){let out=[];for(let k of ['sounds/'+name,'audio/'+name,'tokens/'+name]){k=norm(k);for(let src of [ASSETS,REPO,typeof EMBED!=='undefined'?EMBED:{}]){let u=src[k];if(u&&src===REPO&&/^https?:|^assets\//.test(u))u+='?r='+SND_REV;if(u&&!out.includes(u))out.push(u)}}return out}
function soundUrl(name){return soundUrls(name)[0]||null}
function saveSound(){try{localStorage.setItem(SND_KEY,JSON.stringify(sndPrefs))}catch(e){}}
function syncSoundUI(){let b=$('muteButton');if(b){b.classList.toggle('off',!sndPrefs.on);b.title=sndPrefs.on?'Sound on (click to mute)':'Sound off (click to turn on)';b.setAttribute('aria-pressed',String(sndPrefs.on))}if($('sound'))$('sound').checked=sndPrefs.on;if($('volume'))$('volume').value=Math.round(sndPrefs.vol*100);if($('volumeVal'))$('volumeVal').textContent=Math.round(sndPrefs.vol*100)+'%'}
function setSound(on){sndPrefs.on=on;saveSound();syncSoundUI();saveSettings();if(on){unlockSound(true);playSound('cube')}}
let sndKeep=null;
// iPad/iPhone: the ringer switch mutes Web Audio unless the page is also "playing media", so loop a silent clip
function keepAudioAlive(){try{if(navigator.audioSession&&!(typeof Video!=='undefined'&&Video.active&&Video.active()))navigator.audioSession.type='playback'}catch(e){}try{if(!sndKeep){sndKeep=new Audio('data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==');sndKeep.loop=true;sndKeep.volume=.01;sndKeep.setAttribute('playsinline','')}if(sndKeep.paused)sndKeep.play().catch(()=>{})}catch(e){}}
function unlockSound(g){keepAudioAlive();try{if(!sndCtx&&g){let A=window.AudioContext||window.webkitAudioContext;if(A){sndCtx=new A();sndCtx.born=Date.now();setTimeout(preloadSounds,400)}}
 // Safari can leave an engine stuck "suspended" after a page reload: if a tap could not wake it, throw it away and build a fresh one
 if(sndCtx&&g&&sndCtx.state!=='running'&&!sndCtx.rebuilt){let old=sndCtx;if(old.state==='suspended'||old.state==='interrupted'){old.resume&&old.resume();setTimeout(()=>{if(sndCtx===old&&old.state!=='running'){let A=window.AudioContext||window.webkitAudioContext;try{old.close()}catch(e){}sndBuf={};sndMaster=null;sndCtx=new A();sndCtx.rebuilt=true;sndCtx.resume();setTimeout(preloadSounds,400)}},500)}}
 if(sndCtx&&sndCtx.state!=='running'){sndCtx.resume();if(!sndCtx.iosKick){sndCtx.iosKick=true;let b=sndCtx.createBuffer(1,1,22050),n=sndCtx.createBufferSource();n.buffer=b;n.connect(sndCtx.destination);n.start(0)}}}catch(e){}}
// iPad/iPhone only allow sound after a tap: any tap re-opens it if sound is switched on
for(let ev of ['pointerdown','touchend','click','keydown'])document.addEventListener(ev,()=>{if(sndPrefs.on)unlockSound(true)},{passive:true,capture:true});
function decodeUrl(url){if(!sndCtx)return Promise.resolve(null);if(!sndBuf[url])sndBuf[url]=fetch(url).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>new Promise((ok,no)=>sndCtx.decodeAudioData(a,ok,no))).catch(()=>null).then(b=>{if(!b)delete sndBuf[url];return b});return sndBuf[url]}   // a failed load is never remembered, so a sound cannot disappear for good
// try the local folder, then the repo, then the built-in copy
async function soundBuffer(name){if(!sndCtx)return null;for(let u of soundUrls(name)){let b=await decodeUrl(u);if(b)return b}return null}
function soundBeep(url,vol,delay){setTimeout(()=>{try{let a=new Audio(url);a.volume=Math.min(1,vol);a.play().catch(()=>{})}catch(e){}},delay)}
let sndMaster=null;
function masterOut(){if(!sndMaster||sndMaster.ctx!==sndCtx){sndMaster=sndCtx.createDynamicsCompressor();sndMaster.ctx=sndCtx;sndMaster.threshold.value=-8;sndMaster.ratio.value=6;sndMaster.connect(sndCtx.destination)}return sndMaster}
function preloadSounds(){if(!sndCtx||sndCtx.state!=='running')return;for(let n of Object.keys(SND_VOL))for(let u of soundUrls(n)){decodeUrl(u);break}}
let sndSeqNext=0;
let actUntil=0,sndDur={};   // the board counts as busy until this time (sounds playing, pieces moving)
function markBusy(ms){actUntil=Math.max(actUntil,performance.now()+ms)}
function playSound(name,delay=0){if(name!=='chime'&&name!=='heartbeat'&&name!=='train')markBusy(delay+(sndDur[name]??.7)*1000);if(!sndPrefs.on)return;let url=soundUrl(name);if(!url)return;if(name!=='cube'&&name!=='move'){let t=Math.max(performance.now()+delay,sndSeqNext);sndSeqNext=t+450;delay=Math.max(0,t-performance.now())}let now=performance.now()+delay;if(sndLast[name]&&Math.abs(now-sndLast[name])<45)return;sndLast[name]=now;
 let vol=sndPrefs.vol*(SND_VOL[name]??.9);(window.soundLog=window.soundLog||[]).push(name);unlockSound();
 let viaBuffer=()=>soundBuffer(name).then(b=>{if(!b||!sndCtx||sndCtx.state!=='running'){soundBeep(url,vol,0);return}let s=sndCtx.createBufferSource(),g=sndCtx.createGain();sndDur[name]=b.duration;s.buffer=b;s.playbackRate.value=name==='cube'?0.94+Math.random()*.12:1;g.gain.value=vol*SND_BOOST;s.connect(g).connect(masterOut());s.start(sndCtx.currentTime+Math.max(0,delay)/1000)});
 if(!sndCtx){soundBeep(url,vol,delay);return}
 // Safari suspends the audio engine when idle or after a tab switch: wake it first, and fall back to a plain audio element if it will not wake
 if(sndCtx.state!=='running'){Promise.race([Promise.resolve(sndCtx.resume()).catch(()=>{}),new Promise(r=>setTimeout(r,350))]).then(()=>{if(sndCtx.state==='running')viaBuffer();else soundBeep(url,vol,0)});return}
 viaBuffer()}

let railNoiseBuf=null;
function playRailHammer(durationMs=800){
  markBusy(durationMs);
  if(!sndPrefs.on)return;
  unlockSound(true);
  if(!sndCtx||sndCtx.state!=='running'){playSound('clank');return}
  if(!railNoiseBuf||railNoiseBuf.sampleRate!==sndCtx.sampleRate){
    let len=Math.floor(sndCtx.sampleRate*0.08);
    railNoiseBuf=sndCtx.createBuffer(1,len,sndCtx.sampleRate);
    let ch=railNoiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(len*0.22));
  }
  let now=sndCtx.currentTime+0.01,burstDur=Math.min(Math.max(0.25,(durationMs*0.78)/1000),2.4),hits=Math.max(8,Math.min(18,Math.round(burstDur/0.105)+1)),volScale=sndPrefs.vol*SND_BOOST*0.8;
  for(let i=0;i<hits;i++){
    let frac=i/(hits-1),jitter=(i===0||i===hits-1)?0:(Math.random()-0.5)*0.012,t=now+frac*burstDur+jitter;
    let pitch=0.62+Math.random()*0.12+frac*0.04,gainVal=((i===hits-1)?0.52:(0.30+Math.random()*0.10))*volScale;
    let ns=sndCtx.createBufferSource();ns.buffer=railNoiseBuf;
    let bp=sndCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(2400*pitch,t);bp.Q.setValueAtTime(2.5,t);
    let ng=sndCtx.createGain();ng.gain.setValueAtTime(gainVal*0.6,t);ng.gain.exponentialRampToValueAtTime(0.001,t+0.025);
    ns.connect(bp).connect(ng).connect(masterOut());ns.start(t);
    for(let [mult,dur,amp] of [[1,0.055,0.35],[2.73,0.032,0.2]]){
      let osc=sndCtx.createOscillator();osc.type='triangle';
      osc.frequency.setValueAtTime(1380*pitch*mult,t);osc.frequency.exponentialRampToValueAtTime(1380*pitch*mult*0.92,t+dur);
      let og=sndCtx.createGain();og.gain.setValueAtTime(gainVal*amp,t);og.gain.exponentialRampToValueAtTime(0.001,t+dur);
      osc.connect(og).connect(masterOut());osc.start(t);osc.stop(t+dur+0.005);
    }
  }
}
function playHospitalBuild(){
  markBusy(1100);
  if(!sndPrefs.on)return;
  unlockSound(true);
  if(!sndCtx||sndCtx.state!=='running'){playSound('hospital');return}
  if(!railNoiseBuf||railNoiseBuf.sampleRate!==sndCtx.sampleRate){
    let len=Math.floor(sndCtx.sampleRate*0.08);
    railNoiseBuf=sndCtx.createBuffer(1,len,sndCtx.sampleRate);
    let ch=railNoiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(len*0.22));
  }
  let now=sndCtx.currentTime+0.015,vol=sndPrefs.vol*SND_BOOST*0.75,out=masterOut();
  for(let [dt,f0,f1,dur,amp,nf,nq] of [[0,180,70,0.09,0.70,1100,2.0],[0.14,210,82,0.085,0.72,1350,2.2],[0.28,240,95,0.10,0.78,0,0]]){
    let t=now+dt,o=sndCtx.createOscillator(),g=sndCtx.createGain();
    o.type='triangle';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(vol*amp,t+0.006);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g).connect(out);o.start(t);o.stop(t+dur+0.01);
    if(nf){
      let ns=sndCtx.createBufferSource();ns.buffer=railNoiseBuf;
      let bp=sndCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(nf,t);bp.Q.setValueAtTime(nq,t);
      let ng=sndCtx.createGain();ng.gain.setValueAtTime(0.0001,t);ng.gain.linearRampToValueAtTime(vol*0.30,t+0.006);ng.gain.exponentialRampToValueAtTime(0.0001,t+0.05);
      ns.connect(bp).connect(ng).connect(out);ns.start(t);ns.stop(t+0.06);
    }
  }
  let bt=now+0.42;
  for(let [mult,amp,dur] of [[1,0.55,0.65],[2.0,0.25,0.49],[2.98,0.14,0.33]]){
    let o=sndCtx.createOscillator(),g=sndCtx.createGain();
    o.type='sine';o.frequency.setValueAtTime(659.25*mult,bt);
    g.gain.setValueAtTime(0.0001,bt);g.gain.linearRampToValueAtTime(vol*0.52*amp,bt+0.01);g.gain.exponentialRampToValueAtTime(0.0001,bt+dur);
    o.connect(g).connect(out);o.start(bt);o.stop(bt+dur+0.02);
  }
}
function playPatientSteps(durMs=900,delayMs=0){
  if(!sndPrefs.on)return;
  unlockSound(true);
  if(!sndCtx||sndCtx.state!=='running')return;
  if(!railNoiseBuf||railNoiseBuf.sampleRate!==sndCtx.sampleRate){
    let len=Math.floor(sndCtx.sampleRate*0.08);
    railNoiseBuf=sndCtx.createBuffer(1,len,sndCtx.sampleRate);
    let ch=railNoiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(len*0.22));
  }
  let now=sndCtx.currentTime+0.015+Math.max(0,delayMs)/1000,scale=Math.max(0.65,Math.min(1.75,durMs/900)),vol=sndPrefs.vol*SND_BOOST*0.65,out=masterOut();
  for(let [dt,f] of [[0,175],[0.16,195],[0.32,180],[0.48,200],[0.64,185]]){
    let t=now+dt*scale,o=sndCtx.createOscillator(),g=sndCtx.createGain();
    o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*0.45,t+0.055);
    g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(vol*0.48,t+0.005);g.gain.exponentialRampToValueAtTime(0.0001,t+0.055);
    o.connect(g).connect(out);o.start(t);o.stop(t+0.065);
    let ns=sndCtx.createBufferSource();ns.buffer=railNoiseBuf;
    let bp=sndCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(900,t);bp.Q.setValueAtTime(2.0,t);
    let ng=sndCtx.createGain();ng.gain.setValueAtTime(0.0001,t);ng.gain.linearRampToValueAtTime(vol*0.22,t+0.005);ng.gain.exponentialRampToValueAtTime(0.0001,t+0.045);
    ns.connect(bp).connect(ng).connect(out);ns.start(t);ns.stop(t+0.055);
  }
  let at=now+0.80*scale,ao=sndCtx.createOscillator(),ag=sndCtx.createGain();
  ao.type='triangle';ao.frequency.setValueAtTime(340,at);ao.frequency.exponentialRampToValueAtTime(150,at+0.06);
  ag.gain.setValueAtTime(0.0001,at);ag.gain.linearRampToValueAtTime(vol*0.45,at+0.005);ag.gain.exponentialRampToValueAtTime(0.0001,at+0.06);
  ao.connect(ag).connect(out);ao.start(at);ao.stop(at+0.07);
}
function playPingTone(soft){
  if(!sndPrefs.on)return;
  unlockSound(true);
  if(!sndCtx||sndCtx.state!=='running')return;
  let now=sndCtx.currentTime+0.01,vol=sndPrefs.vol*SND_BOOST*(soft?0.18:0.25);
  for(let [dt,freq,dur] of [[0,660,0.09],[0.075,880,0.14]]){
    let o=sndCtx.createOscillator(),g=sndCtx.createGain();
    o.type='sine';o.frequency.setValueAtTime(freq,now+dt);
    g.gain.setValueAtTime(0.0001,now+dt);
    g.gain.linearRampToValueAtTime(vol,now+dt+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001,now+dt+dur);
    o.connect(g).connect(masterOut());o.start(now+dt);o.stop(now+dt+dur+0.01);
  }
}
// "Test sound": plays a sound on demand and reports what the browser is doing, so problems can be pinned down
async function testSound(){let out=$('soundStatus');let say=t=>{out.textContent=t};say('Testing…');
 let log=[];try{unlockSound(true);if(!sndCtx){say('This browser has no Web Audio. Falling back to a plain audio element.');soundBeep(soundUrl('cube'),.9,0);return}
  if(sndCtx.state!=='running'){await Promise.race([Promise.resolve(sndCtx.resume()).catch(e=>log.push('resume failed: '+e)),new Promise(r=>setTimeout(r,600))])}
  log.push('audio engine: '+sndCtx.state);
  let urls=soundUrls('cube'),got=null;
  for(let x of urls){let kind=/^data:/.test(x)?'built-in':/^https?:/.test(x)?'GitHub':'local folder';try{let r=await fetch(x);if(!r.ok)throw Error('HTTP '+r.status);let ab=await r.arrayBuffer();let b=await new Promise((ok,no)=>sndCtx.decodeAudioData(ab,ok,no));log.push(kind+' copy: loaded');got=got||b}catch(e){log.push(kind+' copy: failed ('+(e&&e.message||e||'blocked')+')')}}
  if(got&&sndCtx.state==='running'){let s=sndCtx.createBufferSource(),g=sndCtx.createGain();s.buffer=got;g.gain.value=Math.max(.3,sndPrefs.vol)*SND_BOOST;s.connect(g).connect(masterOut());s.start();log.push('played through Web Audio')}
  else{log.push('trying plain audio element');let a=new Audio(urls[urls.length-1]||soundUrl('cube'));a.volume=Math.max(.3,sndPrefs.vol);await a.play().then(()=>log.push('plain audio element: playing')).catch(e=>log.push('plain audio element blocked: '+(e&&e.name||e)))}
 }catch(e){log.push('error: '+(e&&e.message||e))}
 say(log.join(' · ')+' · sound setting is '+(sndPrefs.on?'ON':'OFF')+' · volume '+Math.round(sndPrefs.vol*100)+'%')}
$('soundTest').onclick=testSound;
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sndPrefs.on){unlockSound();setTimeout(preloadSounds,300)}});
// Safari keeps the old page's audio engine and "playing media" claim alive across a reload, which can leave the new page silent until Safari is restarted: let go of both when the page goes away, and start fresh when it comes back
window.addEventListener('pagehide',()=>{try{if(sndKeep){sndKeep.pause();sndKeep.removeAttribute('src');sndKeep.load();sndKeep=null}}catch(e){}try{if(navigator.audioSession)navigator.audioSession.type='auto'}catch(e){}try{if(sndCtx&&sndCtx.state!=='closed')sndCtx.close()}catch(e){}sndCtx=null;sndMaster=null;sndBuf={}});
window.addEventListener('pageshow',e=>{if(e.persisted&&sndPrefs.on){sndCtx=null;sndMaster=null;sndBuf={};unlockSound(true)}});

/* ---------- helpers ---------- */
function el(tag,props={},parent){let n=Object.assign(document.createElement(tag),props);if(parent)parent.appendChild(n);return n}
function svg(tag,attrs,parent){let n=document.createElementNS(NS,tag);for(let [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(parent)parent.appendChild(n);return n}
let toastT=null,lastError='';
function notice(t,error=false){$('message').textContent=t;$('message').className=error?'error':'';if(error){lastError=t;toast(t)}}
// In the board view the side message line is hidden, so errors also appear as a short pop-up near the bottom of the board.
function toast(t){let n=$('toast');if(!n)n=el('div',{id:'toast',role:'alert'},document.body);n.textContent=t;n.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{n.hidden=true},7000)}
// Menu settings travel with the save (and with the autosave), and are also remembered between visits.
const SET_KEY='iberia-settings';
function getSettings(){return {fxSpeed:$('fxSpeed').value,showRegions:$('showRegions').checked,showNames:$('showNames').checked,sound:sndPrefs.on,volume:sndPrefs.vol}}
function applySettings(o,withSound){if(!o||typeof o!=='object')return;if(o.fxSpeed!=null&&[...$('fxSpeed').options].some(x=>x.value===String(o.fxSpeed)))$('fxSpeed').value=String(o.fxSpeed);if(typeof o.showRegions==='boolean')$('showRegions').checked=o.showRegions;if(typeof o.showNames==='boolean')$('showNames').checked=o.showNames;
 if(!withSound)return;if(typeof o.volume==='number'&&o.volume>=0&&o.volume<=1)sndPrefs.vol=o.volume;if(typeof o.sound==='boolean')sndPrefs.on=o.sound;saveSound();syncSoundUI()}
function saveSettings(){try{localStorage.setItem(SET_KEY,JSON.stringify(getSettings()))}catch(e){}if(typeof autosave==='function'&&state)autosave()}
function envelope(){return {app:'iberia-prototype',version:VERSION,uiVersion:UI_VERSION,mapSignature:MAP_SIGNATURE,settings:getSettings(),state,commands}}
function autosave(){if(typeof Net!=='undefined'&&Net.active)return;if(state&&state.phase==='setup'&&!(commands&&commands.length))return; /* a fresh, unstarted game must never overwrite the last real game */try{localStorage.setItem(SAVE_KEY,JSON.stringify(envelope()))}catch(e){}}
function uniq(a){return [...new Set(a)]}
function cubeTotal(k){return COLORS.reduce((a,c)=>a+(state.cubes[k]?.[c]||0),0)}
function byCubes(ids){return ids.map((k,i)=>[k,i]).sort((a,b)=>cubeTotal(b[0])-cubeTotal(a[0])||a[1]-b[1]).map(x=>x[0])}
function cubeNote(k){let n=cubeTotal(k);return n?' · '+n+' cube'+(n>1?'s':''):''}
function cityItems(filter){return MAP.cities.filter(filter||(()=>true)).slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>[c.id,c.name])}
function seatItems(filter){return state.players.map((p,i)=>[String(i),plabel(i)]).filter(([i])=>!filter||filter(+i))}
// Choices are shown as buttons. A hidden select keeps the value (and the id) for code that reads it.
function cubeIcons(k,n,parent){let src=asset('tokens/cube-'+k);for(let j=0;j<n;j++){if(src)el('img',{src,alt:k+' cube',className:'cube-'+k+' chipCube'},parent);else el('i',{className:'chipCube dot',style:'background:'+DISEASE[k]},parent)}}
function decorateChip(b,id,v,t){if(id==='disease'&&COLORS.includes(v)){let q=state.players[state.active],n=mode==='treat'&&q.city?(state.cubes[q.city][v]||1):1;b.textContent='';b.title=DISEASES[v];b.setAttribute('aria-label',DISEASES[v]);let w=el('span',{className:'chipCubes solo'},b);cubeIcons(v,n,w);return}
 if(C[v]&&t.startsWith(C[v].name)){b.textContent=C[v].name;let w=el('span',{className:'chipCubes'},b);for(let k of COLORS)cubeIcons(k,state.cubes[v][k]||0,w);return}
 if(String(v).includes('|')&&COLORS.includes(String(v).split('|')[1])&&C[String(v).split('|')[0]]){let [c,k]=v.split('|'),m=/\((\d+)\)/.exec(t);b.textContent=C[c].name;let w=el('span',{className:'chipCubes'},b);cubeIcons(k,m?+m[1]:1,w);return}
 if(/^st_/.test(id)&&COLORS.includes(v)){b.textContent='Remove';b.title='Remove 1 '+v+' cube';let w=el('span',{className:'chipCubes'},b);cubeIcons(v,1,w)}}
function field(label,id,items,value,onchange,parent,opt={}){let l=el('div',{className:'field'},parent);if(opt.mapOnly&&bmOn)l.style.display='none';el('div',{className:'label',textContent:label},l);let s=el('select',{id,hidden:true},l);if(opt.blank)el('option',{value:'',textContent:''},s);for(let [v,t] of items)el('option',{value:v,textContent:t},s);if(items.some(([v])=>String(v)===String(value)))s.value=value;else if(opt.blank)s.value='';else if(items[0])s.value=items[0][0];
 let g=el('div',{className:'choiceGroup'+(items.length>10?' many':'')},l);g.dataset.for=id;let sync=()=>{for(let b of g.children)b.classList.toggle('on',b.dataset.v===s.value)};
 for(let [v,t] of items){let b=el('button',{type:'button',className:'chip'+(C[v]?' city '+C[v].color:''),textContent:t},g);b.dataset.v=String(v);decorateChip(b,id,v,t);b.onclick=()=>{s.value=String(v);sync();onchange(s.value);if(opt.go)autoGo()}}
 sync();s.onchange=()=>{sync();onchange(s.value)};requestAnimationFrame(()=>{let on=g.querySelector('.on');if(on&&g.scrollHeight>g.clientHeight)on.scrollIntoView({block:'nearest'})});return s}
// turn a fixed select (in the page) into buttons; the select stays hidden and holds the value
function buttonize(s){s.hidden=true;let g=s.nextElementSibling;if(!g||!g.classList.contains('choiceGroup')){g=document.createElement('div');g.className='choiceGroup';s.after(g)}g.replaceChildren();g.dataset.for=s.id;
 for(let o of s.options){let b=el('button',{type:'button',className:'chip',textContent:o.textContent},g);b.dataset.v=o.value;b.onclick=e=>{e.preventDefault();s.value=o.value;syncChips();s.dispatchEvent(new Event('change'))}}syncChips()}
function syncChips(){for(let g of document.querySelectorAll('.choiceGroup[data-for]')){let s=document.getElementById(g.dataset.for);if(s)for(let b of g.children)b.classList.toggle('on',b.dataset.v===s.value)}}
// fewer clicks: once nothing is left to choose, the action happens straight away (Undo is available)
function readyToGo(){if(!mode||!canAct()||busy)return false;let p=state.players[state.active],o=legal[mode]||[];if(!o.length)return false;
 let mates=others().some(i=>state.players[i].city===p.city),carrier=(mode==='ship'&&p.role==='sailor'||mode==='train'&&p.role==='railwayman')&&mates;
 if(['attract','htreat','ttswap','profdraw'].includes(mode))return true;
 if(['carriage','train','ship','build','stbuild'].includes(mode)){if(!sel.to||!o.some(c=>c.to===sel.to))return false;if(carrier&&sel.passenger===undefined)return false;
  if(mode==='build'&&p.role==='railwayman'&&!state.doubleRailUsed&&state.railSupply>=2&&!sel.to2Chosen&&ADJ[sel.to].some(n=>n!==p.city&&possible({type:'build',to:sel.to,to2:n})))return false;
  if(mode==='ship'&&p.role!=='sailor')return o.filter(c=>c.to===sel.to).length===1;return true}
 if(mode==='sttreat')return true;
 if(mode==='treat')return p.role!=='rural_doctor'||sel.extraChosen;
 if(mode==='purify')return o.filter(c=>c.region===sel.region).length===1;
 if(mode==='agronomist'||mode==='stwater')return !!sel.region;
 if(mode==='hospital'||mode==='pgive')return o.length===1||sel.otherChosen;
 if(mode==='share')return o.filter(c=>c.other===+sel.other).length===1||sel.dirChosen;
 if(mode==='pswap')return o.filter(c=>c.take===sel.swapTake).length===1;
 if(mode==='research')return p.hand.filter(k=>C[k]&&C[k].color===sel.color).length===5;
 return false}
function tinyClick(){try{if(!sndPrefs.on)return;unlockSound(true);let ctx=sndCtx;if(!ctx||ctx.state!=='running')return;let t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.setValueAtTime(1800,t);o.frequency.exponentialRampToValueAtTime(700,t+.03);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+.04);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.05)}catch(e){}}   // uses the game's one sound engine: Safari only allows a few engines, and an extra one that is never shut down can leave a reloaded page silent until Safari restarts
async function treatCube(k,at){if(!canAct()||busy||cubeView||mapPick)return;let p=state.players[state.active],c=(legal[mode==='sttreat'?'sttreat':'treat']||[]).find(x=>x.color===k);if(!c){if(k==='red'&&hist(state,'red')&&p.city&&state.cubes[p.city].red>1&&state.actions===1&&state.phase==='actions')notice('Typhus: removing a red cube from a city with 2 or more costs 2 actions, and you have 1 left.',true);return}if(p.role==='rural_doctor'&&mode!=='sttreat'){mode='treat';sel.color=k;sel.extra='';sel.extraChosen=false;selectedCards=[];render();return}await perform(at&&p.city2&&p.role!=='rural_doctor'?{...c,at}:{...c})}
async function goNow(){if(!mode||!canAct()||busy)return;let cmd=await makeCmd();if(cmd)perform(cmd)}
async function autoGo(){if(!readyToGo())return;let cmd=await makeCmd();if(!cmd)return;
 // sailing as anyone but the Sailor discards a card; with exactly one matching card it is picked for you, so say so first
 if(cmd.type==='ship'&&cmd.card&&C[cmd.card]&&state.players[state.active].role!=='sailor'&&!await ask('Sail to '+C[cmd.to].name+'? Your only matching City card, '+cardName(cmd.card)+', will be discarded.')){mode='';selectedCards=[];render();return}
 perform(cmd)}
function check(label,checked,onchange,parent){let l=el('label',{className:'check'},parent),c=el('input',{type:'checkbox',checked},l);el('span',{textContent:label},l);c.onchange=()=>onchange(c.checked);return c}
function pawnIcon(role,parent,size=14){let s=svg('svg',{width:size,height:size*1.5,viewBox:'-15 -42 30 45'},parent);drawPawn(s,0,0,role,null,false);return s}

/* ---------- choice / confirm dialog ---------- */
let mapPick=null,ceFrom=null,nursePick=false;   // ceFrom: the Civil Engineer is choosing a connection from this city (shown as glowing tracks)
function mapOnlyOk(){return !!state&&!!state.players[state.active]&&!!$('boardFrame')}
// Setup questions (a Nurse's token, a Civil Engineer's track) open just left of the side panel, level with the choice that was clicked.
let lastPress=null;addEventListener('pointerdown',e=>{lastPress={x:e.clientX,y:e.clientY}},true);
function setupSpot(d,w){let bf=$('boardFrame').getBoundingClientRect(),dh=d.offsetHeight*uiK,cy=lastPress&&lastPress.x>=bf.right-2?lastPress.y:bf.top+bf.height/2;d.style.right='auto';d.style.bottom='auto';d.style.left=Math.max(8,bf.right-w-10)+'px';d.style.top=Math.max(8,Math.min(cy-dh/2,innerHeight-dh-8))+'px';if($('panelLine'))pawnLine(0,0,null)}
function placeCornerAlert(d,kind,options){if(state.phase==='setup'){let bf=$('boardFrame').getBoundingClientRect(),dw=Math.min(280*uiK,bf.width-12);d.style.width=dw/uiK+'px';d.style.maxWidth=dw/uiK+'px';setupSpot(d,dw);return}let bf=$('boardFrame').getBoundingClientRect(),w=bf.width,h=bf.height,pc=PAWN[state.players[state.active].role]||'#555',dw=Math.min((d.classList.contains('btnAlert')?232:d.classList.contains('withCardAlert')?176:280)*uiK,w-12);d.style.width=dw/uiK+'px';d.style.maxWidth=dw/uiK+'px';d.style.right='auto';d.style.bottom='auto';d.style.left='0px';d.style.top='0px';let dh=d.offsetHeight*uiK,sh={cities:[],polys:[]};
 for(let o of options){if(kind==='region'){let rr=R[o];if(rr)sh.polys.push(rr.boundary_cities.filter(k=>C[k]).map(k=>[C[k].x,C[k].y]))}else if(C[o])sh.cities.push([C[o].x,C[o].y])}
 let pp0=null;try{pp0=state.players[state.active].city?pawnPos(state.active,state):null}catch(e){}let [px,py]=pp0||[BOARD_FIT[0]+BOARD_FIT[2]/2,BOARD_FIT[1]+BOARD_FIT[3]/2],fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-BOARD_FIT[1])/BOARD_FIT[3]*h,[x,y]=placeNear(dw,dh,fx,fy,w,h,sh);d.style.left=(bf.left+x)+'px';d.style.top=(bf.top+y)+'px';if(pp0)pawnLine(fx,fy,x,y,dw,dh,pc)}
function placePawnAlert(d){let bf=$('boardFrame').getBoundingClientRect(),w=bf.width,h=bf.height,[px,py]=pawnPos(state.active,state),fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-BOARD_FIT[1])/BOARD_FIT[3]*h,pc=PAWN[state.players[state.active].role]||'#555',dw=Math.min(280*uiK,w-12);d.style.width=dw/uiK+'px';d.style.maxWidth=dw/uiK+'px';d.style.right='auto';d.style.bottom='auto';d.style.left=(bf.left+Math.max(6,Math.min(w-dw-6,fx-dw/2)))+'px';let dh=d.offsetHeight*uiK,top=fy+34;if(top+dh>h-6)top=Math.max(6,fy-34-dh);d.style.top=(bf.top+top)+'px'}
// with no action chosen, clicking a reachable city moves there: carriage/boat at once (undoable); train or ship opens that action
function quickMoves(){let m=new Map();if(mode||!canAct()||state.phase!=='actions')return m;let p=state.players[state.active],rw=p.role==='railwayman'&&others().some(i=>state.players[i].city===p.city);for(let [t,label] of (rw?[['train','move here by train'],['carriage','move here by carriage or boat (1 action)'],['ship','move here by ship']]:[['carriage','move here by carriage or boat (1 action)'],['train','move here by train'],['ship','move here by ship']]))for(let c of legal[t]||[])if(c.to&&!m.has(c.to))m.set(c.to,{type:t,label});return m}
async function quickMove(to){let q=quickMoves().get(to);if(!q)return;if(q.type==='carriage'){let c=(legal.carriage||[]).find(x=>x.to===to);await perform({...c});return}let p=state.players[state.active];if(q.type==='train'||(q.type==='ship'&&p.role==='sailor')){mode=q.type;sel.to=to;sel.to2='';delete sel.passenger;selectedCards=[];let cmd=await makeCmd();mode='';if(cmd)await perform(cmd);else render();return}mode=q.type;sel.to=to;sel.to2='';delete sel.passenger;selectedCards=[];render();autoGo()}
// Other players see "<role> is deciding: ..." while one player answers a question or fills in a popup (this screen only; nothing is stored).
let deciderSeat=null,remoteNoteTimer=null;
function hintPend(text,seat){if(!Net.active||!state.players||state.phase==='setup'||state.status!=='playing')return;let s=seat??deciderSeat??state.active;Net.hint({pend:text==null?null:{seat:s,text:String(text).replace(/\s+/g,' ').slice(0,140)}})}
function showRemoteNote(p){let n=$('remoteNote');if(!p||!state.players[p.seat]){if(n)n.remove();dragOff.rn=[0,0];clearTimeout(remoteNoteTimer);return}if(!n){n=el('div',{id:'remoteNote'},document.body);dragOff.rn=[0,0]}n.replaceChildren();{let bf=$('boardFrame').getBoundingClientRect();n.style.left=(bf.left+bf.width/2)+'px';n.style.top=(bf.top+bf.height/2)+'px'}let q=state.players[p.seat],hd=el('div',{className:'goldTitle dark',style:'font-size:18px'},n),pw=roleAsset('pawns/pawn-',q.role);if(pw)el('img',{src:pw,alt:'',className:'pawn',style:'width:18px;height:27px'},hd);else pawnIcon(q.role,hd,18);hd.append(roleName(q.role)+' is deciding');el('p',{className:'goldSub muted',style:'font-size:14px;margin:0',textContent:p.text},n);clearTimeout(remoteNoteTimer);remoteNoteTimer=setTimeout(()=>showRemoteNote(null),180000)}
let chooseQueue=Promise.resolve();
function choose(title,options,labels,noCancel,card){let p=chooseQueue.then(()=>chooseNow(title,options,labels,noCancel,card));chooseQueue=p.catch(()=>{});return p}
let dlgClosedAt=0;
async function dialogGap(){let t0=Date.now();while((fxCurrent||fxQueue.length)&&Date.now()-t0<20000)await new Promise(r=>setTimeout(r,150));let w=450-(Date.now()-dlgClosedAt);if(w>0&&dlgClosedAt)await new Promise(r=>setTimeout(r,w))}
function dismissHandAlert(){if(fxCurrent&&fxCurrent.kind==='handLimit')nextFx()}
function chooseNow(title,options,labels,noCancel,card,quiet){dismissHandAlert();return dialogGap().then(()=>new Promise(res=>{let wasOpen=[];for(let id of ['menu','logDialog','discardDialog','onlineDialog']){let m=$(id);if(m&&m.open){wasOpen.push(id);m.close()}}   // a question asked from inside a window would otherwise sit dimmed behind it; the window comes back once it is answered
 let d=$('choiceDialog');dragOff.dlg=[0,0];d.style.translate='';d.classList.toggle('noCancel',!!noCancel);let cc=$('choiceCard');cc.replaceChildren();cc.hidden=!card;d.classList.toggle('withCard',!!card);if(card)cc.appendChild(cardFace(card));{let [tt,...nn]=String(title).split('\n'),cn=$('choiceNote');$('choiceTitle').textContent=tt;cn.textContent=nn.join(' ');cn.hidden=!nn.length}if(busy&&!quiet)hintPend(title);let box=$('choiceOptions');box.replaceChildren();
 let kind=options.length&&options.every(o=>typeof o==='string'&&R[o])?'region':options.length&&options.every(o=>typeof o==='string'&&C[o])?'city':null;
 let yn=options.length===2&&options[0]==='yes'&&options[1]==='no';d.classList.toggle('yesno',yn);let finish=v=>{d.close();dlgClosedAt=Date.now();if(busy&&!quiet)hintPend(null);for(let id of wasOpen)showDialog(id);d.classList.remove('mapPick','pawnAlert','btnAlert','withCardAlert','sideChoice');d.style.width=d.style.maxWidth='';if($('panelLine'))pawnLine(0,0,null);d.style.left=d.style.top=d.style.right=d.style.bottom='';if(mapPick){mapPick=null;paint()}res(v)};
 box.classList.toggle('mapOnly',!!kind&&(options.length>8||bmOn));
 options.forEach((o,i)=>{let isCube=COLORS.includes(o)&&asset('tokens/cube-'+o),b=el('button',{textContent:isCube?'':labels?.[i]??o,title:isCube?(labels?.[i]??o):'',className:isCube?'cubeBtn':'',onclick:()=>finish(o)},box);if(isCube)el('img',{src:asset('tokens/cube-'+o),alt:o},b);if(kind){b.onmouseenter=()=>{if(mapPick){mapPick.hover=o;paint()}};b.onmouseleave=()=>{if(mapPick){mapPick.hover=null;paint()}}}});
 $('choiceCancel').onclick=()=>finish(null);d.oncancel=e=>{e.preventDefault();if(!noCancel)finish(null)};
 if(kind){mapPick={kind,options:new Set(options),pick:finish,hover:null,opened:performance.now(),nurse:nursePick,waterGhost:!nursePick,canCancel:!noCancel};if(!(bmOn&&mapOnlyOk()&&nursePick&&kind==='region')){d.classList.add('mapPick');el('p',{className:'mapHint',textContent:ceFrom?(bmOn?'Click a glowing track on the map.':'Or click a glowing track on the map.'):(bmOn?'Click a highlighted ':'Or click a highlighted ')+(kind==='region'?'region':'city')+' on the map.'},box);d.show();if(bmOn&&mapOnlyOk()){d.classList.add('pawnAlert');if(card)d.classList.add('withCardAlert');placeCornerAlert(d,kind,options)}}paint();if(bmOn)positionPawnPanel()}else if(bmOn){d.classList.add('sideChoice');d.show();let bf=$('boardFrame').getBoundingClientRect(),w=Math.min(300*uiK,bf.width-24);d.style.width=w/uiK+'px';d.style.maxWidth=w/uiK+'px';d.style.right='auto';d.style.bottom='auto';let dh=d.offsetHeight*uiK;if(state.phase==='setup')setupSpot(d,w);else{d.style.left=Math.max(8,bf.left+bf.width/2-w/2)+'px';d.style.top=Math.max(8,Math.min(bf.top+bf.height/2-dh/2,innerHeight-dh-8))+'px'}}else d.showModal()}))}
async function ask(q){return (await choose(q,['yes','no'],['Yes — agreed','No']))==='yes'}

/* ---------- layout ---------- */
// Scaled interface (on by default; ?scale=0 turns it off): the MacBook Air 15" window is the reference. The board fills its space as before; the side panel and every pop-up keep their Mac proportions and grow or shrink as a whole.
const UISCALE=(()=>{let q=null;try{q=new URLSearchParams(location.search).get('scale')}catch(e){}try{if(q==='1')localStorage.removeItem('iberiaScale');if(q==='0')localStorage.setItem('iberiaScale','0');return q==='0'?false:q==='1'?true:localStorage.getItem('iberiaScale')!=='0'}catch(e){return q!=='0'}})();   // on by default; ?scale=0 turns it off (remembered), ?scale=1 turns it back on
if(UISCALE)document.documentElement.classList.add('uiScale');
const REF_W=1710,REF_H=1040,REF_PANEL=210,REF_PANEL_MAX=270;let uiK=1;   // uiK: pop-up scale (1 when scaling is off)
let customStripW=(()=>{try{let v=+localStorage.getItem('iberiaStripW');return v>=100&&v<=480?v:0}catch(e){return 0}})();
function saveStripW(w){customStripW=w;try{if(w)localStorage.setItem('iberiaStripW',String(Math.round(w)));else localStorage.removeItem('iberiaStripW')}catch(e){}}
function fitScaled(W,H,pad,gap){pad=2;gap=3;let A=BOARD_FIT[2]/BOARD_FIT[3],u=Math.max(.3,Math.min(H/REF_H,W/REF_W)),minP=REF_PANEL*u;
 let wantP=customStripW?Math.max(100,Math.min(480,W-2*pad-gap-320,customStripW)):minP;
 let boardH=Math.max(200,H-2*pad),boardW=boardH*A;if(boardW>W-2*pad-gap-wantP){boardW=Math.max(200,W-2*pad-gap-wantP);boardH=boardW/A}
 let P=Math.floor(W-2*pad-gap-boardW),p=Math.min(P/REF_PANEL,u),maxIW=customStripW?Math.max(REF_PANEL_MAX,wantP/p):REF_PANEL_MAX,iw=Math.min(P/p,maxIW);P=Math.floor(iw*p);let ih=(H-2*pad)/p,aw=Math.max(84,Math.min(168,iw-46,(ih-330)/3.6));uiK=u;
 let v={'--boardW':boardW+'px','--boardH':boardH+'px','--stripW':P+'px','--appW':W+'px','--appH':H+'px','--aw':aw+'px','--pw':iw+'px','--ph':ih+'px','--ps':String(p),'--ui':String(u),'--bs':String(+(boardW/1478).toFixed(4))};
 for(let st of [$('app').style,document.documentElement.style])for(let [k,x] of Object.entries(v))st.setProperty(k,x);setBoardMode(true)}
function fitLayout(){let W=document.documentElement.clientWidth,H=innerHeight,pad=6,gap=6,bar=34,minSide=W>=1600?370:W>=1200?322:290,maxSide=560;
 let boardH=Math.max(200,H-2*pad-bar-gap),boardW=boardH*BOARD_FIT[2]/BOARD_FIT[3];
 // Wide windows (a Mac): the board fills the height and the hands live in strips on both sides.
 let free=W-2*pad-2*gap-boardW,wantBM=!LEGACY_SIDEBAR_LAYOUT;
 if(wantBM&&UISCALE){fitScaled(W,H,pad,gap);return}
 if(wantBM){let strip=customStripW?Math.max(100,Math.min(480,W-2*pad-gap-320,customStripW)):214;if(!customStripW&&state.phase!=='setup'){let bw=(H-2*pad)*BOARD_FIT[2]/BOARD_FIT[3];strip=Math.max(100,Math.min(214,Math.floor(W-2*pad-gap-bw)))}boardH=Math.max(200,H-2*pad);boardW=boardH*BOARD_FIT[2]/BOARD_FIT[3];if(boardW>W-2*pad-gap-strip){boardW=W-2*pad-gap-strip;boardH=boardW*BOARD_FIT[3]/BOARD_FIT[2]}
  let stripW=Math.floor(Math.min(customStripW?480:270,W-2*pad-gap-boardW)),aw=Math.max(84,Math.min(168,stripW-46,(H-330)/3.6)),st2=$('app').style;
  for(let [k,v] of Object.entries({'--boardW':boardW,'--boardH':boardH,'--stripW':stripW,'--appW':W,'--appH':H,'--aw':aw}))st2.setProperty(k,v+'px');document.documentElement.style.setProperty('--aw',aw+'px');st2.setProperty('--bs',String(+(boardW/1478).toFixed(4)));setBoardMode(true);return}
 setBoardMode(false);
 if(boardW>W-2*pad-gap-minSide){boardW=Math.max(300,W-2*pad-gap-minSide);boardH=boardW*BOARD_FIT[3]/BOARD_FIT[2]}
 let side=Math.min(maxSide,Math.max(minSide,W-2*pad-gap-boardW));
 let appW=2*pad+boardW+gap+side,appH=H;
 document.querySelector('aside').classList.toggle('roomy',H>=950&&side>=440);
 let st=$('app').style;for(let [k,v] of Object.entries({'--boardW':boardW,'--boardH':boardH,'--sideW':side,'--appW':appW,'--appH':appH}))st.setProperty(k,v+'px')}

/* ---------- board view (wide windows): hands in side strips, actions in a ring around the pawn ---------- */
// Set to true to bring back the old sidebar layout (kept in the code, never shipped by default).
const LEGACY_SIDEBAR_LAYOUT=/[?&]layout=sidebar/.test(location.search);
let bmOn=false,ringOpen=false,ringHide=false,ringHideKey='';   // ringHide: the player hid the End/Undo buttons by clicking the pawn (lasts for this phase)
const ASIDE_IDS=['turnStatus','phaseLabel','turnBox','hands','message','setupPanel','cityList','resources'];
function setBoardMode(on){if(on===bmOn)return;bmOn=on;let app=$('app'),main=document.querySelector('main'),aside=document.querySelector('aside'),ring=$('ring');
 if(!ring){ring=el('div',{id:'ring'},$('boardFrame'))}
 let R=$('rightStrip');if(!R){R=el('div',{id:'rightStrip'});main.appendChild(R);
  let rz=el('div',{id:'stripResizer',title:'Drag to resize panel · Double-click to reset'},R);
  let drag=null;
  rz.addEventListener('pointerdown',e=>{if(e.button>0)return;let w=parseFloat($('app').style.getPropertyValue('--stripW'))||R.getBoundingClientRect().width;drag={x:e.clientX,w};try{rz.setPointerCapture(e.pointerId)}catch(_){}rz.classList.add('drag');e.preventDefault()});
  rz.addEventListener('pointermove',e=>{if(!drag)return;saveStripW(Math.max(100,Math.min(480,drag.w+(drag.x-e.clientX))));fitLayout()});
  let endDrag=()=>{if(!drag)return;drag=null;rz.classList.remove('drag')};
  rz.addEventListener('pointerup',endDrag);rz.addEventListener('pointercancel',endDrag);
  rz.addEventListener('dblclick',()=>{saveStripW(0);fitLayout()});
  let vs=el('section',{id:'videoStrip',hidden:true},R);el('div',{id:'videoGrid',hidden:true},vs);el('div',{id:'videoBar'},vs);el('p',{id:'videoMsg',hidden:true},vs);
 }
 app.classList.toggle('bm',on);$('ringToggle').onclick=toggleRing;
 let tb=$('topBtns'),bf=$('boardFrame');if(!tb){tb=el('div',{id:'topBtns'},bf);el('div',{id:'cubeCounts'},bf);el('div',{id:'tokTip',hidden:true},bf);el('div',{id:'verTag',innerHTML:'v'+UI_VERSION+'<br>built __BUILD__'},bf);svg('svg',{id:'ringLines'},ring)}
 for(let id of ['newButton','menuButton','logButton','rulesLink'])on?tb.appendChild($(id)):$('footer').before($(id));
 let pb=$('pingBtn');if(!pb){pb=el('button',{id:'pingBtn',type:'button',textContent:'Ping',title:'Point on the map (or Option-click)'},tb);pb.onclick=()=>togglePing()}else if(on)tb.appendChild(pb);pb.hidden=!on;
 tb.hidden=!on;$('cubeCounts').hidden=!on;
 if(on){for(let id of ['setupPanel','turnBox','hands','message','turnStatus','resources'])R.appendChild($(id));ring.appendChild($('actionButtons'));let pp=$('pawnPanel');if(!pp)pp=el('div',{id:'pawnPanel',hidden:true},bf);el('div',{id:'pawnNote'},pp);for(let id of ['actionForm','confirm','actionHint'])pp.appendChild($(id));aside.style.display='none';R.style.display=''}
 else{for(let id of ASIDE_IDS)aside.appendChild($(id));$('actionArea').insertBefore($('actionButtons'),$('actionForm'));{let aa=$('actionArea');for(let id of ['actionForm','confirm','actionHint'])aa.appendChild($(id));let pp=$('pawnPanel');if(pp)pp.hidden=true}aside.style.display='';R.style.display='none'}
 if(typeof Video!=='undefined')Video.render();
 ringOpen=false;if(typeof state!=='undefined'&&state)setTimeout(render,0)}
let pingMode=false;
function togglePing(force){pingMode=force===undefined?!pingMode:!!force;let b=$('pingBtn');if(b)b.classList.toggle('on',pingMode);let bf=$('boardFrame');if(bf)bf.classList.toggle('pingMode',pingMode)}
function showMapPing(p){
  let g=$('flyers');if(!g||!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
  let col=p.color||'#ffd93a',grp=svg('g',{'pointer-events':'none'},g);
  let reduced=+$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(let n=0;n<2;n++)svg('circle',{cx:p.x,cy:p.y,r:24,fill:'none',stroke:col,'stroke-width':5,class:reduced?'':'mapPingRing',style:reduced?'':('animation-delay:'+n*.22+'s')},grp);
  svg('circle',{cx:p.x,cy:p.y,r:8,fill:col,stroke:'#fff','stroke-width':2.5},grp);
  if(p.name){
    let t=svg('text',{x:p.x,y:p.y-24,'text-anchor':'middle',fill:'#fff8e7',stroke:'#2b1e10','stroke-width':5,'paint-order':'stroke',style:'font:700 22px var(--font)'},grp);
    t.textContent=p.name;
  }
  playPingTone(true);
  setTimeout(()=>grp.remove(),2100);
}
$('boardFrame')?.addEventListener('click',e=>{
  if(!pingMode&&!e.altKey)return;
  if(e.target.closest&&e.target.closest('#topBtns,#pingBtn'))return;
  let b=$('board'),m=b&&b.getScreenCTM();if(!m)return;
  e.preventDefault();e.stopPropagation();
  let x=(e.clientX-m.e)/m.a,y=(e.clientY-m.f)/m.d;
  if(pingMode)togglePing(false);
  let mySeat=typeof Net!=='undefined'&&Net.active&&state&&state.players?state.players.findIndex((_,i)=>mine(i)):-1;
  let color=mySeat>=0&&state.players[mySeat]?PAWN[state.players[mySeat].role]:'#ffd93a';
  let name=typeof Net!=='undefined'&&Net.active?(Net.name||''):'';
  let pt={x:Math.round(x),y:Math.round(y),color,name};
  showMapPing(pt);
  if(typeof Net!=='undefined'&&Net.active)Net.hint({ping:pt});
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pingMode)togglePing(false)});
function ringAvail(){return bmOn&&state.status==='playing'&&state.phase==='actions'&&holdActive==null&&mine(state.active)&&!inLobby()&&!fxCurrent&&!fxQueue.length&&!mapPick&&!mode}
let ringWait=0,ringWaitT=0;
function lastIsDiscard(){let c=commands[commands.length-1];return !!c&&c.type==='discard'&&history.length>0}
function ruStyle(ru,x,y,w){ru.style.cssText=`position:absolute;left:${x-17}px;top:${y+42*uiK-17}px;width:34px;height:34px;padding:0;font-size:13px;pointer-events:auto;border-radius:50%;align-items:center;justify-content:center;border:2px solid ${PAWN[state.players[state.active].role]||'#555'};box-shadow:0 2px 8px #0008;margin:0;display:${ru.hidden?'none':'inline-flex'}`}
// Finds the spot closest to the pawn where a box of rw x rh does not cover anything that has to stay clickable
function placeNear(rw,rh,fx,fy,w,h,shapes){let sx=w/BOARD_FIT[2],sy=h/BOARD_FIT[3],tp=([x,y])=>[(x-BOARD_FIT[0])*sx,(y-BOARD_FIT[1])*sy],polys=(shapes.polys||[]).map(P=>P.map(tp)),cities=(shapes.cities||[]).map(tp),cr=27*sx+6;
 let inPoly=(x,y,P)=>{let c=false;for(let a=0,b=P.length-1;a<P.length;b=a++){let [xa,ya]=P[a],[xb,yb]=P[b];if((ya>y)!==(yb>y)&&x<(xb-xa)*(y-ya)/(yb-ya)+xa)c=!c}return c};
 let cost=(x,y)=>{let n=0,nx=Math.max(2,Math.ceil(rw/22)),ny=Math.max(2,Math.ceil(rh/22));for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){let px=x+rw*i/nx,py=y+rh*j/ny,hit=false;for(let [cx,cy] of cities)if(Math.hypot(px-cx,py-cy)<cr){hit=true;break}if(!hit)for(let P of polys)if(inPoly(px,py,P)){hit=true;break}if(hit)n++}return n};
 let clampX=x=>Math.max(6,Math.min(w-rw-6,x)),clampY=y=>Math.max(6,Math.min(h-rh-6,y)),best=null,dirs=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8].map(k=>Math.PI/2+k*Math.PI/8);
 if(!polys.length&&!cities.length)return [clampX(fx-rw/2),clampY(fy+30)];
 for(let r=0;r<=420;r+=16){for(let a of dirs){let x=clampX(fx+Math.cos(a)*(rw/2+24+r)-rw/2),y=clampY(fy+Math.sin(a)*(rh/2+30+r*.7)-rh/2),c=cost(x,y);if(!best||c<best.c){best={c,x,y};if(c===0)return [x,y]}}}
 return [best.x,best.y]}
function topPawn(L,fx,fy){let bf=$('boardFrame'),k=bf.clientWidth/BOARD_FIT[2],q=state.players[state.active];if(!q||!q.city)return;let g=svg('g',{transform:`translate(${fx},${fy}) scale(${k})`},L);drawPawn(g,0,0,q.role,null,false)}
function pawnLine(fx,fy,x,y,rw,rh,pc){let bf=$('boardFrame'),L=$('panelLine');if(!L){L=svg('svg',{id:'panelLine',style:'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5'});bf.appendChild(L)}L.replaceChildren();if(x==null)return;let tx=Math.max(x,Math.min(x+rw,fx)),ty=Math.max(y,Math.min(y+rh,fy));if(Math.hypot(tx-fx,ty-fy)<8)return;svg('line',{x1:fx,y1:fy+2,x2:tx,y2:ty,stroke:pc,'stroke-width':3,'stroke-opacity':.8,'stroke-linecap':'round'},L);topPawn(L,fx,fy)}
let epiHoldUntil=0,epiHoldTimer=null;
function positionPawnPanel(){let pp=$('pawnPanel');if(!pp)return;addGrips();
 let fh=typeof fullHands==='function'&&state&&state.status==='playing'&&!['epidemic','setup','ended'].includes(state.phase)?fullNow():[],who=fh.length?fh[0]:state.active,q=state.players[who];
 let note=$('pawnNote'),over=fh.length&&q&&mine(who)?q.hand.length-handLimit(q):0,form=$('actionForm'),hasForm=!!mode&&!!form.children.length&&canAct();
 let waitFx=!!fxCurrent||fxQueue.length>0||!!flyTarget||drawHide.size>0||!!document.getElementById('infFx'),waitEpi=performance.now()<epiHoldUntil;
 if(over>0&&!hasForm&&(waitFx||waitEpi)){over=0;clearTimeout(epiHoldTimer);epiHoldTimer=setTimeout(positionPawnPanel,waitFx?120:Math.max(20,epiHoldUntil-performance.now()+20))}
 note.replaceChildren();if(over>0){let top=el('div',{className:'hlTop'},note),pw=roleAsset('pawns/pawn-',q.role);if(pw)el('img',{src:pw,alt:'',className:'hlPawn'},top);else pawnIcon(q.role,top,20);top.append((who!==state.active?plabel(who)+': ':'')+'Discard '+over+' card'+(over>1?'s':''));el('span',{className:'hlBadge',textContent:q.hand.length+' / '+handLimit(q)},top);el('div',{className:'hlSub',textContent:'Click a card in hand, or play an Event.'},note)}note.style.display=over>0?'':'none';
 let compact=hasForm&&over<=0&&[...form.children].every(c=>c.classList.contains('cancelMode')||getComputedStyle(c).display==='none');
 let show=bmOn&&!inLobby()&&(over>0||hasForm);pp.hidden=!show;pp.classList.toggle('noteOnly',!hasForm);pp.classList.toggle('compact',compact);if(!show){pawnLine(0,0,null);return}
 let bf=$('boardFrame'),w=bf.clientWidth,h=bf.clientHeight,[px,py]=pawnPos(who,state),fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-BOARD_FIT[1])/BOARD_FIT[3]*h,pc=PAWN[q.role]||'#555',pw=Math.min(280,(w-12)/uiK);
 pp.title=compact?($('actionHint').textContent||''):'';
 pp.style.cssText=compact?`position:absolute;left:0;top:0;border-color:${pc};--pc:${pc}`:`position:absolute;width:${pw}px;left:0;top:0;--pc:${pc}`;
 if(!hasForm&&over>0){let [ax,ay]=DECK_SLOTS.infDeck,[bx,by,bw2,bh2]=DECK_SLOTS.infDisc,sx=w/BOARD_FIT[2],sy=h/BOARD_FIT[3],L=(ax-BOARD_FIT[0])*sx,R=(bx+bw2-BOARD_FIT[0])*sx,T2=(ay-BOARD_FIT[1])*sy,B=(by+bh2-BOARD_FIT[1])*sy;
  pp.style.width=Math.max(240,Math.min(390,(R-L)/uiK))+'px';let rw=pp.offsetWidth*uiK,rh=pp.offsetHeight*uiK,x=Math.max(0,Math.min(w-rw,(L+R)/2-rw/2)),y=Math.max(0,Math.min(h-rh,(T2+B)/2-rh/2));pp.style.left=x+'px';pp.style.top=y+'px';pawnLine(0,0,null);return}
 let rw=pp.offsetWidth*uiK,rh=pp.offsetHeight*uiK,[x,y]=placeNear(rw,rh,fx,fy,w,h,hasForm?avoidShapes:{cities:[],polys:[]});
 let dk=mode+'|'+who+'|'+hasForm+'|'+over;if(dragOff.pk!==dk){dragOff.pk=dk;dragOff.pp=[0,0]}let o=dragOff.pp||[0,0];x=Math.max(0,Math.min(w-rw,x+o[0]));y=Math.max(0,Math.min(h-rh,y+o[1]));pp.style.left=x+'px';pp.style.top=y+'px';pawnLine(fx,fy,x,y,rw,rh,pc)}
var dragOff={cn:{}};
function toCorner(t,isPP,k){let bf=$('boardFrame').getBoundingClientRect(),r=t.getBoundingClientRect(),o=dragOff[k]||[0,0],i=((dragOff.cn[k]??-1)+1)%4;dragOff.cn[k]=i;let m=8,bx=r.left-bf.left,by=r.top-bf.top,tx=i%2?bf.width-r.width-m:m,ty=i<2?bf.height-r.height-m:m;
 if(isPP){dragOff.pp=[o[0]+tx-bx,o[1]+ty-by];positionPawnPanel()}else{dragOff[k]=[o[0]+tx-bx,o[1]+ty-by];t.style.translate=dragOff[k][0]+'px '+dragOff[k][1]+'px'}}
function addGrips(){}
(function(){let cur=null;document.addEventListener('pointerdown',e=>{let t=e.target.closest&&e.target.closest('#choiceDialog,#pawnPanel,#eventDialog,#discardDialog,#remoteNote');if(!t||(t.id==='pawnPanel'&&t.classList.contains('noteOnly'))||e.button>0||e.target.closest('button,input,select,a,textarea'))return;if(t.id==='discardDialog'){let r=t.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;let dl=e.target.closest('#discardContent');if(dl&&dl.scrollHeight>dl.clientHeight)return}let isPP=t.id==='pawnPanel',key=isPP?'pp':t.id==='eventDialog'?'ev':t.id==='discardDialog'?'disc':t.id==='remoteNote'?'rn':'dlg';cur={t,isPP,key,x:e.clientX,y:e.clientY,moved:false,grip:!!e.target.closest('.winGrip'),o:dragOff[key]||[0,0]};try{t.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});document.addEventListener('pointermove',e=>{if(!cur)return;if(Math.hypot(e.clientX-cur.x,e.clientY-cur.y)>4)cur.moved=true;let o=[cur.o[0]+e.clientX-cur.x,cur.o[1]+e.clientY-cur.y];if(cur.isPP){dragOff.pp=o;positionPawnPanel()}else{dragOff[cur.key]=o;cur.t.style.translate=o[0]+'px '+o[1]+'px'}});let up=()=>{if(cur&&cur.grip&&!cur.moved)toCorner(cur.t,cur.isPP,cur.key);cur=null};document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up)})();
function positionRing(){let ring=$('ring'),np=$('nextPhase'),un=$('undo');if(!ring)return;
 {let k=state.turn+':'+state.active+':'+state.phase;if(k!==ringHideKey){ringHideKey=k;ringHide=false}}
 positionPawnPanel();
 let re=$('ringEnd'),ru=$('ringUndo');if(!re){re=el('button',{id:'ringEnd',type:'button',onclick:()=>$('nextPhase').click()},ring);ru=el('button',{id:'ringUndo',type:'button',className:'undoBtn',innerHTML:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',onclick:()=>$('undo').click()},ring)}
 $('app').classList.toggle('inMode',!!mode);
 {let infOk=bmOn&&state.status==='playing'&&['infection','epidemic'].includes(state.phase)&&mine(state.active)&&!np.hidden&&!inLobby();$('app').classList.toggle('ringInf',infOk);
  if(infOk){ringOpen=false;ring.hidden=ringHide;re.textContent=np.textContent;re.disabled=np.disabled;re.classList.add('primary');for(let b of $('actionButtons').children)b.style.display='none';re.style.display='';let dU=lastIsDiscard()&&!un.hidden;ru.hidden=!dU;ru.disabled=un.disabled;ru.title='Undo discard';ru.setAttribute('aria-label','Undo discard');
   let bf=$('boardFrame'),w=bf.clientWidth,h=bf.clientHeight,[px,py]=pawnPos(state.active,state),fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-BOARD_FIT[1])/BOARD_FIT[3]*h,bw=Math.max(190,Math.min(260,np.textContent.length*8.2)),x=Math.max(bw*uiK/2+4,Math.min(w-bw*uiK/2-4,fx)),y=Math.min(h-(dU?78:30)*uiK,fy+34*uiK),lines=$('ringLines');lines.replaceChildren();lines.setAttribute('style','position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
   svg('line',{x1:fx,y1:fy+2,x2:x,y2:y-18,stroke:PAWN[state.players[state.active].role]||'#555','stroke-width':2,'stroke-opacity':.6},lines);
   re.style.cssText=`position:absolute;left:${x-bw/2}px;top:${y-19}px;width:${bw}px;min-height:38px;height:auto;display:inline-flex;align-items:center;justify-content:center;padding:3px 12px 7px;font-size:14.5px;line-height:1.15;font-weight:600;pointer-events:auto;border-radius:999px;border:2px solid #1d4f33;background-color:#2f5d46;color:#f6e8cd;box-shadow:0 2px 10px #000a;margin:0`;re.style.display='none';ruStyle(ru,x,y-44*uiK,120);if(ru.hidden||ringHide){ring.hidden=true;lines.replaceChildren()}return}
  re.classList.remove('primary')}
 let ok=ringAvail();if(!ok)ringOpen=false;
 if(!(ok&&state.actions===0))ringWait=0;
 if(ok&&state.actions===0){ringOpen=false;let nNeed=nurseNeedsPlace();if(!ringWait)ringWait=Date.now();let rem=500-(Date.now()-ringWait);if(rem>0){ring.hidden=true;clearTimeout(ringWaitT);ringWaitT=setTimeout(positionRing,rem+15);return}ring.hidden=ringHide;re.textContent=np.textContent;re.disabled=np.disabled;ru.hidden=un.hidden;ru.disabled=un.disabled;{let ut=lastIsDiscard()?'Undo discard':'Undo';ru.title=ut;ru.setAttribute('aria-label',ut)}re.classList.add('primary');for(let b of $('actionButtons').children)b.style.display='none';
  let bf=$('boardFrame'),w=bf.clientWidth,h=bf.clientHeight,[px,py]=pawnPos(state.active,state),fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-BOARD_FIT[1])/BOARD_FIT[3]*h,bw=Math.max(190,Math.min(260,np.textContent.length*8.2)),x=Math.max(bw*uiK/2+4,Math.min(w-bw*uiK/2-4,fx)),y=Math.min(h-(ru.hidden?30:78)*uiK,fy+50*uiK),lines=$('ringLines');lines.replaceChildren();lines.setAttribute('style','position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
  svg('line',{x1:fx,y1:fy+2,x2:x,y2:nNeed&&!ru.hidden?y+46*uiK:y-18,stroke:PAWN[state.players[state.active].role]||'#555','stroke-width':2,'stroke-opacity':.6},lines);
  re.style.cssText=`position:absolute;left:${x-bw/2}px;top:${y-19}px;width:${bw}px;min-height:38px;height:auto;display:inline-flex;align-items:center;justify-content:center;padding:3px 12px 7px;font-size:14.5px;line-height:1.15;font-weight:600;pointer-events:auto;border-radius:999px;border:2px solid #1d4f33;background-color:#2f5d46;color:#f6e8cd;box-shadow:0 2px 10px #000a;margin:0${nNeed?'':';display:none'}`;
  ruStyle(ru,x,nNeed?y+4*uiK:y-44*uiK,lastIsDiscard()?120:90);if((ru.hidden&&!nNeed)||ringHide){ring.hidden=true;lines.replaceChildren()}return}
 re.classList.remove('primary');let show=ok&&ringOpen;ring.hidden=!show;if(!show)return;
 re.textContent=np.textContent;re.disabled=np.disabled;ru.hidden=un.hidden;ru.disabled=un.disabled;{let ut=lastIsDiscard()?'Undo discard':'Undo';ru.title=ut;ru.setAttribute('aria-label',ut)}
 let bf=$('boardFrame'),w=bf.clientWidth,h=bf.clientHeight,[px,py]=pawnPos(state.active,state),fx=(px-BOARD_FIT[0])/BOARD_FIT[2]*w,fy=(py-6-BOARD_FIT[1])/BOARD_FIT[3]*h,items=[...(canAct()?[...$('actionButtons').children]:[]),...(ru.hidden?[]:[ru]),re],n=items.length,pc=PAWN[state.players[state.active].role]||'#555';
 for(let b of [...$('actionButtons').children,ru,re])b.style.display=items.includes(b)?'':'none';
 let ws=items.map(b=>b===re?(state.players[state.active].role==='time_traveler'?170:150):b===ru?34:46),H=46,k=uiK,wv=ws.map(x=>x*k),Hv=H*k,rx=92*k,ry=66*k,pos;
 let layout=()=>items.map((b,i)=>{let a=-Math.PI/2+i*2*Math.PI/n;return n===1?[0,-70*k]:[Math.cos(a)*rx,Math.sin(a)*ry]}),clash=ps=>{for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(ps[i][0]-ps[j][0])<(wv[i]+wv[j])/2+6*k&&Math.abs(ps[i][1]-ps[j][1])<Hv+6*k)return true;return false};
 pos=layout();while(clash(pos)&&rx<300*k){rx+=10*k;ry+=7*k;pos=layout()}
 let cx=Math.max(rx+wv[0]/2+4,Math.min(w-rx-wv[0]/2-4,fx)),cy=Math.max(ry+Hv/2+4,Math.min(h-ry-Hv/2-4,fy)),lines=$('ringLines');lines.replaceChildren();lines.setAttribute('style','position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
 setTimeout(()=>{if(lines.isConnected&&!lines.querySelector('g'))topPawn(lines,fx,fy)},0);items.forEach((b,i)=>{let x=cx+pos[i][0],y=cy+pos[i][1];svg('line',{x1:fx,y1:fy,x2:x,y2:y,stroke:pc,'stroke-width':3,'stroke-opacity':.8,'stroke-linecap':'round'},lines);
  let ico=b===ru||b.classList.contains('iconBtn');b.style.cssText=`position:absolute;left:${x-ws[i]/2}px;top:${y-(b===ru?17:b===re?21:H/2)}px;width:${ws[i]}px;${b===re?'min-height:34px;height:auto':'height:'+(b===ru?34:H)+'px'};padding:${ico?0:b===re?'3px 10px 7px':'0 6px 3px'};font-size:${b===re?13.5:12.5}px;line-height:1.15;pointer-events:auto;border-radius:${b===ru?'50%':b===re?'999px':'23px'};display:inline-flex;align-items:center;justify-content:center;border:2px solid ${b===re?'#1d4f33':pc};box-shadow:0 2px 8px #0008;margin:0;${b===re?'background-color:#2f5d46;color:#f6e8cd;':''}`})}
function tokTip(node,tok,n,wide){node.onmouseenter=e=>{if(!bmOn)return;let t=$('tokTip'),bf=$('boardFrame').getBoundingClientRect();t.replaceChildren();el('img',{src:tokenImg(tok),className:wide?'wide':''},t);el('b',{textContent:n()+' remaining'},t);t.hidden=false;t.style.left=(e.clientX-bf.left+14)+'px';t.style.top=(e.clientY-bf.top-34)+'px'};node.onmousemove=e=>{let bf=$('boardFrame').getBoundingClientRect(),t=$('tokTip');t.style.left=(e.clientX-bf.left+14)+'px';t.style.top=(e.clientY-bf.top-34)+'px'};node.onmouseleave=()=>{let t=$('tokTip');if(t)t.hidden=true};return node}
function toggleRing(){if(mode==='peek')return;if(!mode&&state.status==='playing'&&(['infection','epidemic'].includes(state.phase)||(state.phase==='actions'&&state.actions===0))&&$('ring')&&($('ring').hidden===false||ringHide)){ringHide=!ringHide;positionRing();return}if(mode){mode='';selectedCards=[];ringOpen=true;render();return}ringOpen=!ringOpen;positionRing()}

/* ---------- legality ---------- */
function possible(cmd){try{transact(state,cmd);return true}catch(e){return !!e.needChoice}}
function canAct(){return holdActive==null&&state.status==='playing'&&state.phase==='actions'&&state.actions>0&&!fullNow().length&&mine(state.active)&&!inLobby()}
function nurseNeedsPlace(){return state.status==='playing'&&state.phase==='actions'&&state.actions===0&&state.players[state.active]?.role==='nurse'&&state.prevention===null}
function others(){return state.players.map((_,i)=>i).filter(i=>i!==state.active)}
function choicesFor(type){if(!canAct())return [];let p=state.players[state.active],base={type},cities=p.hand.filter(k=>C[k]);
 if(type==='build'&&p.role==='civil_engineer')return [{...base,to:p.city2}].filter(possible);
 if(['carriage','train','build','stbuild'].includes(type))return MAP.cities.map(c=>({...base,to:c.id})).filter(possible);
 if(type==='ship'){if(p.role==='sailor')return MAP.cities.map(c=>({...base,to:c.id})).filter(possible);return MAP.cities.flatMap(c=>cities.map(card=>({...base,to:c.id,card}))).filter(possible)}
 if(type==='treat'||type==='sttreat')return COLORS.map(color=>({...base,color})).filter(possible);
 if(['attract','htreat','ttswap','profdraw'].includes(type))return [base].filter(possible);
 if(type==='hospital')return [base].filter(possible);
 if(type==='share')return others().flatMap(o=>['give','take'].map(direction=>({...base,other:o,direction,consent:true}))).filter(possible);
 if(type==='pgive')return others().map(o=>({...base,other:o,consent:true})).filter(possible);
 if(type==='pswap')return cities.flatMap(card=>state.discard.filter(k=>C[k]).map(t=>({...base,card,take:t}))).filter(possible);
 if(type==='peek')return p.role==='scientist'&&state.playerDeck.length?[{...base,order:state.playerDeck.slice(0,3)}].filter(possible):[];
 if(type==='research')return COLORS.map(color=>({...base,color,cards:cities.filter(k=>C[k].color===color).slice(0,5)})).filter(possible);
 if(type==='agronomist'||type==='stwater')return MAP.regions.map(r=>({...base,region:r.id})).filter(possible);
 if(type==='purify')return uniq(locs(p).flatMap(c=>C[c].region_ids)).flatMap(r=>cities.map(card=>({...base,region:r,card}))).filter(possible);
 return []}
function recompute(){for(let t of TYPES)legal[t]=choicesFor(t);if(mode&&!legal[mode]?.length)mode='';selectedCards=selectedCards.filter(k=>state.players[state.active].hand.includes(k))}

/* ---------- perform with choices + reveals ---------- */
/* ---------- pawn movement animation ---------- */
let pawnFlying=new Set(),pawnFlights=new Map();
function pawnPos(i,st){let q=st.players[i];if(q.city2){let [x,y]=edgePt(q.city,q.city2,.5);return [x,y+8]}let mates=st.players.map((x,k)=>x.city===q.city&&!x.city2?k:-1).filter(k=>k>=0),n=mates.length,j=mates.indexOf(i),ps=pawnSpot(q.city,n),c=C[q.city];return [c.x+ps.dx+(j-(n-1)/2)*20,c.y-4+ps.dy]}
function pawnMoves(before,how){if(before.phase==='setup'||state.phase==='setup'||+$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches)return [];let out=[];state.players.forEach((a,i)=>{let b=before.players[i];if(!b||!b.city||!a.city||(b.city===a.city&&b.city2===a.city2))return;out.push({i,from:pawnPos(i,before),to:pawnPos(i,state),fc:b.city,tc:a.city,how:i===before.active&&['carriage','train','ship'].includes(how)?how:null})});for(let m of out)pawnFlying.add(m.i);return out}
function railPath(a,b){let adj={};for(let k of state.rails){let [x,y]=k.split('|');(adj[x]=adj[x]||[]).push(y);(adj[y]=adj[y]||[]).push(x)}let prev={[a]:null},q=[a];while(q.length){let c=q.shift();if(c===b)break;for(let n of adj[c]||[])if(!(n in prev)){prev[n]=c;q.push(n)}}if(!(b in prev))return null;let path=[],c=b;while(c!==null){path.unshift(c);c=prev[c]}return path}
let waterKeep=new Map(),waterRet=0,aquaNodes=new Set(),waterHide=new Map(),waterPend=0,railPend=0,railHide=new Set(),railTimers=[],afterFx=[],microHide=new Set(),microFlying=0;

// Victory: fireworks and confetti over the whole page for a few seconds.
function victoryShow(ms){if(matchMedia('(prefers-reduced-motion: reduce)').matches||+$('fxSpeed').value<0)return;
 let cv=document.getElementById('victoryFx')||el('canvas',{id:'victoryFx'},document.body),dpr=Math.min(2,devicePixelRatio||1),W=cv.width=innerWidth*dpr,H=cv.height=innerHeight*dpr,x=cv.getContext('2d'),P=[],t0=performance.now(),last=t0,next=0,COL=['#ffd93a','#ff5a4a','#4ab4ff','#5be37d','#ffffff','#ff8ad8','#ffb347'];
 cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70';
 let burst=(cx,cy,n)=>{let c=COL[Math.random()*COL.length|0],c2=COL[Math.random()*COL.length|0];for(let i=0;i<n;i++){let a=Math.random()*6.283,v=(2+Math.random()*5.5)*dpr;P.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:.07*dpr,life:1,d:.011+Math.random()*.01,c:Math.random()<.5?c:c2,r:(1.6+Math.random()*1.6)*dpr,spark:1})}},
 confetti=n=>{for(let i=0;i<n;i++)P.push({x:Math.random()*W,y:-20*dpr,vx:(Math.random()-.5)*2*dpr,vy:(1.5+Math.random()*3)*dpr,g:.02*dpr,life:1,d:.0035,c:COL[Math.random()*COL.length|0],r:(3+Math.random()*4)*dpr,rot:Math.random()*6,vr:(Math.random()-.5)*.4,w:1})};
 let tick=now=>{let el_=now-t0,dt=Math.min(3,(now-last)/16.7);last=now;x.clearRect(0,0,W,H);
  if(el_<ms-2000){if(now>next){next=now+260+Math.random()*340;burst((.15+Math.random()*.7)*W,(.12+Math.random()*.4)*H,60+Math.random()*30|0)}if(Math.random()<.5)confetti(2)}
  P.forEach(p=>{p.vy+=p.g*dt;p.vx*=p.spark?.985:1;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=p.d*dt;if(p.w){p.rot+=p.vr*dt;p.vx+=Math.sin(p.rot)*.03*dpr}x.globalAlpha=Math.max(0,p.life);x.fillStyle=p.c;if(p.w){x.save();x.translate(p.x,p.y);x.rotate(p.rot);x.scale(1,Math.cos(p.rot*2));x.fillRect(-p.r,-p.r/2,p.r*2,p.r);x.restore()}else{x.beginPath();x.arc(p.x,p.y,p.r,0,6.283);x.fill()}});
  P=P.filter(p=>p.life>0&&p.y<H+30);x.globalAlpha=1;
  if(el_<ms||P.length)requestAnimationFrame(tick);else cv.remove()};requestAnimationFrame(tick)}
// A newly researched disease: the microscope flies in like a cube, the fanfare plays with the celebration popup.
function flyMicro(c){let speed=+$('fxSpeed').value;if(!microHide.has(c))return;
 let land=()=>{microHide.delete(c);paint()};
 if(speed<0||matchMedia('(prefers-reduced-motion: reduce)').matches){land();return}
 let [x,t,bt,dx=1.5,dy=1]=RESEARCH_POS[c],h=bt-t,H=h*1.03,tx=x+dx,ty=t+h/2+dy,[ox,oy]=[760,520],cx=(ox+tx)/2,cy=Math.min(oy,ty)-170,P=[],cum=[0],img=asset('tokens/research-'+c),g=$('flyers'),dur=1300;
 for(let n=0;n<=60;n++){let u=n/60,a=(1-u)*(1-u),b=2*(1-u)*u,k=u*u;P.push([a*ox+b*cx+k*tx,a*oy+b*cy+k*ty]);if(n)cum.push(cum[n-1]+Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]))}
 let frames=[],N=30;for(let q=0;q<=N;q++){let fr=q/N,d=fr*cum[60],m=1;while(m<60&&cum[m]<d)m++;let w=cum[m]>cum[m-1]?(d-cum[m-1])/(cum[m]-cum[m-1]):0,x1=P[m-1][0]+(P[m][0]-P[m-1][0])*w,y1=P[m-1][1]+(P[m][1]-P[m-1][1])*w;frames.push({transform:`translate(${x1}px,${y1}px) scale(${2.6+(1-2.6)*fr})`,opacity:Math.min(1,fr*12),offset:fr})}
 let node=img?svg('image',{href:img,x:-H/2,y:-H/2,width:H,height:H},g):svg('circle',{r:17,fill:DISEASE[c],stroke:'#f6e8cd','stroke-width':3},g);
 node.animate(frames,{duration:dur,easing:'linear',fill:'both'});microFlying++;
 setTimeout(()=>{microFlying--;node.remove();land()},dur)}
// Marker alert: rings and a label around the marker that just moved, with a dramatic hit.
function markerAlert(kind,val){if(+$('fxSpeed').value<0)return;let [x,y]=kind==='rate'?RATE_POS[val]:OUT_POS[Math.min(8,val)],G=document.getElementById('markerFx');if(!G){G=document.createElementNS(NS,'g');G.id='markerFx';G.style.pointerEvents='none';$('flyers').parentNode.appendChild(G)}G.replaceChildren();
 let txt=kind==='rate'?'Infection rate '+RATE[val]:'Outbreaks '+val+' / 8',w=txt.length*16+30,lx=kind==='rate'?x-w/2:x-w-48,ly=kind==='rate'?y+62:y-22;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches===false)for(let i=0;i<3;i++){let c=svg('circle',{cx:x,cy:y,r:30,fill:'none',stroke:'#ff3b2f','stroke-width':5},G);c.animate([{transform:'scale(.6)',opacity:.95,transformOrigin:`${x}px ${y}px`},{transform:'scale(2.4)',opacity:0,transformOrigin:`${x}px ${y}px`}],{duration:1100,delay:i*260,easing:'ease-out',fill:'both'})}
 playSound('marker');setTimeout(()=>{if(G.isConnected)G.replaceChildren()},2200)}
// Pawn and railroad animations wait until the popups on screen are gone.
function animAfterFx(fn){if(fxCurrent||fxQueue.length)afterFx.push(fn);else fn()}
function railGeom(k){let [a,b]=k.split('|');return railSpot(a,b)}
function stopRailFlights(){railTimers.forEach(clearTimeout);railTimers=[];railHide.clear();waterHide.clear();waterKeep.clear();waterRet=0;aquaNodes.forEach(n=>n.remove());aquaNodes.clear();waterPend=0;if(railPend){railPend=0;if(typeof drawSupply==='function'&&typeof state!=='undefined'&&state)drawSupply()}let L=$('railFly');if(L)L.replaceChildren();let rr=$('railRoll');if(rr)rr.remove();let rd=$('railRollDefs');if(rd)rd.remove()}
// A purification token placed on a region flies in from the end of the Water column and lands with a splash.
// A purification token that protects a city stays on the map while the "Infection prevented" popup is up. When the popup is gone, its region flashes a soft blue and the token flies back to the Water column.
function waterQuiet(){return +$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches}
function waterKeepAdd(f){f._wk=[];if(waterQuiet()||f.preview)return;for(let x of f.blocked||[])if(x.by==='water'&&x.region){let cnt=x.n||1;for(let k=0;k<cnt;k++)f._wk.push(x.region);waterKeep.set(x.region,(waterKeep.get(x.region)||0)+cnt);waterRet+=cnt}if(f._wk.length){paint();drawSupply()}}
function aquaFlash(rid){let r=MAP.regions.find(x=>x.id===rid),bi=$('boardImage');if(!r||!bi)return;
 let pl=document.createElementNS(NS,'polygon');pl.setAttribute('points',regionPoly(r));pl.setAttribute('fill','#5daeff');pl.style.pointerEvents='none';pl.style.opacity=0;bi.after(pl);aquaNodes.add(pl);   // a flat, light blue tint with no border, right above the map so every token and city sits on top of it
 pl.animate([{opacity:0},{opacity:.38,offset:.2},{opacity:.38,offset:.42},{opacity:0}],{duration:1500,fill:'both'}).onfinish=()=>{pl.remove();aquaNodes.delete(pl)}}
function waterRelease(f){let ids=f&&f._wk;if(!ids||!ids.length)return 0;f._wk=null;let bc=$('board').getScreenCTM(),img=tokenImg('purification'),L=$('railFly')||el('div',{id:'railFly'},document.body),base=state.waterSupply-waterRet,m=new Map();
 for(let id of ids)m.set(id,(m.get(id)||0)+1);for(let [id,c] of m)waterHide.set(id,(waterHide.get(id)||0)+c);paint();drawSupply();
 let seen=new Map(),step=550,dur=1000;
 ids.forEach((id,j)=>{let occ=seen.get(id)||0;seen.set(id,occ+1);let n=Math.min((state.water[id]||0)+(waterKeep.get(id)||0),8),t=document.querySelector('#board image[data-r="'+id+'#'+(n-1-occ)+'"]'),sl=[...document.querySelectorAll('#cubeCounts img.water')].sort((u,v)=>u.dataset.i-v.dataset.i),q=sl.find(e=>+e.dataset.i===base+j)||sl[sl.length-1],delay=150+j*step,done=()=>{waterKeep.set(id,Math.max(0,(waterKeep.get(id)||0)-1));if(!waterKeep.get(id))waterKeep.delete(id);let c=(waterHide.get(id)||1)-1;if(c>0)waterHide.set(id,c);else waterHide.delete(id);waterRet=Math.max(0,waterRet-1);paint();drawSupply()};
  railTimers.push(setTimeout(()=>{aquaFlash(id);playSound('water')},delay));
  if(!q||!t||!bc||!img){railTimers.push(setTimeout(done,delay));return}
  let a=t.getBoundingClientRect(),b=q.getBoundingClientRect(),x0=a.left+a.width/2,y0=a.top+a.height/2,x1=b.left+b.width/2,y1=b.top+b.height/2,W=a.width;if(+q.dataset.i!==base+j&&sl.length>1){let p2=sl[sl.length-2].getBoundingClientRect(),k=base+j-sl[sl.length-1].dataset.i;x1+=k*(b.left-p2.left);y1+=k*(b.top-p2.top)}let s1=Math.max(.3,b.width/W),cx=(x0+x1)/2,cy=Math.min(y0,y1)-70,frames=[],N=24;
  for(let k=0;k<=N;k++){let fr=k/N,e=fr*fr*(3-2*fr),u=1-e;frames.push({transform:`translate(${u*u*x0+2*u*e*cx+e*e*x1}px,${u*u*y0+2*u*e*cy+e*e*y1}px) scale(${1+(s1-1)*e})`,opacity:1,offset:fr})}
  let node=el('img',{src:img,style:`position:fixed;left:${-W/2}px;top:${-W/2}px;width:${W}px;height:${W}px;pointer-events:none;z-index:${60+ids.length-j};opacity:0`},L);node.animate(frames,{duration:dur,delay,easing:'linear',fill:'both'});
  railTimers.push(setTimeout(()=>{node.remove();done()},delay+dur))});
 return 150+(ids.length-1)*step+650}
function startWaterFlights(ids){if(!ids.length)return;let reduced=+$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches,bc=$('board').getScreenCTM(),img=tokenImg('purification');
 if(reduced||!bc||!img){waterHide.clear();waterPend=0;paint();drawSupply();return}
 paint();drawSupply();let L=$('railFly')||el('div',{id:'railFly'},document.body),dur=950;
 ids.forEach((id,i)=>{let q=document.querySelector('#cubeCounts img.water[data-i="'+(state.waterSupply+ids.length-1-i)+'"]'),occ=ids.slice(0,i).filter(x=>x===id).length,tot=ids.filter(x=>x===id).length,t=document.querySelector('#board image[data-r="'+id+'#'+(Math.min(state.water[id],8)-tot+occ)+'"]'),delay=i*600,land=()=>{let c=(waterHide.get(id)||1)-1;if(c>0)waterHide.set(id,c);else waterHide.delete(id);paint()};
  if(!q||!t){railTimers.push(setTimeout(()=>{waterPend=Math.max(0,waterPend-1);drawSupply();land()},delay));return}
  let a=q.getBoundingClientRect(),b=t.getBoundingClientRect(),x0=a.left+a.width/2,y0=a.top+a.height/2,x1=b.left+b.width/2,y1=b.top+b.height/2,W=b.width,s0=Math.max(.3,a.width/W),cx=(x0+x1)/2,cy=Math.min(y0,y1)-70,frames=[],N=24;
  for(let k=0;k<=N;k++){let fr=k/N,e=fr*fr*(3-2*fr),u=1-e;frames.push({transform:`translate(${u*u*x0+2*u*e*cx+e*e*x1}px,${u*u*y0+2*u*e*cy+e*e*y1}px) scale(${s0+(1-s0)*e})`,opacity:Math.min(1,fr*10),offset:fr})}
  let node=el('img',{src:img,style:`position:fixed;left:${-W/2}px;top:${-W/2}px;width:${W}px;height:${W}px;pointer-events:none;z-index:60`},L);node.animate(frames,{duration:dur,delay,easing:'linear',fill:'both'});
  railTimers.push(setTimeout(()=>{waterPend=Math.max(0,waterPend-1);drawSupply()},delay));railTimers.push(setTimeout(()=>{playSound('water');node.remove();land()},delay+dur))})}
// New railroads fly in from the Railroad tokens counter (middle of the board if the counter is not showing), then land with a low clank.
function buildRailMorphTarget(geom,fromEnd,rev,numTies){
 let trackW=11,railHalf1=trackW*0.27,railThick1=Math.max(0.75,trackW*0.085),tieW1=Math.max(1.6,trackW*0.19),tieLen1=trackW,tieStep=trackW*0.72;
 let count=Math.max(3,Math.floor(geom.usable/tieStep)),actualStep=geom.usable/(count+0.4),allTies=[];
 for(let k=0;k<=count;k++){
  let d=geom.startD+actualStep*(k+0.2);if(d<geom.startD+1||d>geom.endD-1)continue;
  let s=geom.sampleAtDist(d),hJ=(((k*73+geom.a.charCodeAt(1)*19)%7)-3)*0.18;
  allTies.push({k,d,s,hJ});
 }
 let K=Math.min(numTies,allTies.length),chosen,dMin,dMax,initLen;
 if(fromEnd){
  if(!rev){chosen=allTies.slice(0,K);dMin=geom.startD;dMax=Math.min(geom.endD,chosen[K-1].d+actualStep*0.45);initLen=dMax-geom.startD}
  else{chosen=allTies.slice(allTies.length-K);dMin=Math.max(geom.startD,chosen[0].d-actualStep*0.45);dMax=geom.endD;initLen=geom.endD-dMin}
 }else{
  let st=Math.max(0,Math.floor((allTies.length-K)/2));
  chosen=allTies.slice(st,st+K);dMin=Math.max(geom.startD,chosen[0].d-actualStep*0.45);dMax=Math.min(geom.endD,chosen[K-1].d+actualStep*0.45);initLen=dMax-dMin;
 }
 let midD=(dMin+dMax)/2,midS=geom.sampleAtDist(midD),baseAng=Math.atan2(midS.ty,midS.tx)*180/Math.PI,flipped=false;
 if(baseAng>90){baseAng-=180;flipped=true}if(baseAng<-90){baseAng+=180;flipped=true}
 let rad=baseAng*Math.PI/180,ca=Math.cos(-rad),sa=Math.sin(-rad),toLocal=(x,y)=>{let dx=x-midS.x,dy=y-midS.y;return [dx*ca-dy*sa,dx*sa+dy*ca]};
 let tieTargets=chosen.map(t=>{
  let [lx,ly]=toLocal(t.s.x,t.s.y),ta=Math.atan2(t.s.ty,t.s.tx)*180/Math.PI,da=((ta-baseAng+540)%360)-180,hJ=Math.abs(da)>90?-t.hJ:t.hJ;
  if(da>90)da-=180;if(da<-90)da+=180;return {lx,ly,da,hJ};
 }).sort((u,v)=>u.lx-v.lx);
 let P=14,railSamples=[];
 for(let i=0;i<=P;i++){
  let frac=flipped?(1-i/P):(i/P),d=dMin+(dMax-dMin)*frac,s=geom.sampleAtDist(d),[lx,ly]=toLocal(s.x,s.y),[nx0,ny0]=toLocal(midS.x+s.nx,midS.y+s.ny),sgn=ny0>=0?1:-1;
  railSamples.push({lx,ly,nx:nx0*sgn,ny:ny0*sgn});
 }
 return {K,actualStep,initLen,x1:midS.x,y1:midS.y,baseAng,tieTargets,railSamples,tieW1,tieLen1,railHalf1,railThick1};
}
function createRailMorphEls(parent,K){
 let g=svg('g',{opacity:'0'},parent),ties=[];
 for(let i=0;i<K;i++){let tg=svg('g',{},g),rect=svg('rect',{rx:'0.5',fill:'#96511e',stroke:'#2b190b','stroke-width':'0.35'},tg),hi=svg('line',{stroke:'#b97032'},tg);ties.push({tg,rect,hi})}
 let railOut=[0,1].map(()=>svg('path',{fill:'none',stroke:'#1e1915','stroke-linecap':'round','stroke-linejoin':'round'},g));
 let railIn=[0,1].map(()=>svg('path',{fill:'none',stroke:'#5a524a','stroke-linecap':'round','stroke-linejoin':'round'},g));
 let spikes=[];for(let i=0;i<K;i++)spikes.push([0,1].map(()=>svg('circle',{fill:'#181310'},g)));
 return {g,ties,railOut,railIn,spikes};
}
function updateRailMorphEls(els,ms,s0,m,px,py,rot,lift){
 let K=ms.K,step0=7.29*s0,tieW0=3.18*s0,tieLen0=21.09*s0,railHalf0=5.77*s0,railThick0=1.65*s0,railPad0=3.1*s0;
 let tieW=tieW0+(ms.tieW1-tieW0)*m,tieLen=tieLen0+(ms.tieLen1-tieLen0)*m,railHalf=railHalf0+(ms.railHalf1-railHalf0)*m,railThick=railThick0+(ms.railThick1-railThick0)*m;
 let railOuter=railThick+0.55,hiStroke=Math.max(0.5,tieW*0.22),spikeR=Math.max(0.4,railThick*0.45);
 let u0Start=-((K-1)/2)*step0-railPad0,u0End=((K-1)/2)*step0+railPad0;
 els.g.setAttribute('transform',`translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${lift.toFixed(3)})`);
 for(let i=0;i<K;i++){
  let t1=ms.tieTargets[i],u0=(i-(K-1)/2)*step0,lx=u0+(t1.lx-u0)*m,ly=t1.ly*m,da=t1.da*m,hJ=t1.hJ*m,ti=els.ties[i];
  ti.tg.setAttribute('transform',`translate(${lx.toFixed(2)} ${ly.toFixed(2)}) rotate(${da.toFixed(2)})`);
  ti.rect.setAttribute('x',(-tieW/2).toFixed(2));ti.rect.setAttribute('y',(-tieLen/2+hJ).toFixed(2));ti.rect.setAttribute('width',tieW.toFixed(2));ti.rect.setAttribute('height',tieLen.toFixed(2));
  ti.hi.setAttribute('x1',(-tieW*0.18).toFixed(2));ti.hi.setAttribute('y1',(-tieLen*0.42+hJ).toFixed(2));ti.hi.setAttribute('x2',(-tieW*0.18).toFixed(2));ti.hi.setAttribute('y2',(tieLen*0.42+hJ).toFixed(2));ti.hi.setAttribute('stroke-width',hiStroke.toFixed(2));
  let rad=da*Math.PI/180,nx=-Math.sin(rad),ny=Math.cos(rad);
  for(let sIdx=0;sIdx<2;sIdx++){let side=sIdx===0?-1:1,sp=els.spikes[i][sIdx];sp.setAttribute('cx',(lx+nx*railHalf*side).toFixed(2));sp.setAttribute('cy',(ly+ny*railHalf*side).toFixed(2));sp.setAttribute('r',spikeR.toFixed(2))}
 }
 let P=ms.railSamples.length-1;
 for(let sIdx=0;sIdx<2;sIdx++){
  let side=sIdx===0?-1:1,dStr='';
  for(let p=0;p<=P;p++){
   let rs=ms.railSamples[p],u0=u0Start+(u0End-u0Start)*(p/P),lx=u0+(rs.lx-u0)*m,ly=rs.ly*m,nx=rs.nx*m,ny=1+(rs.ny-1)*m,nLen=Math.hypot(nx,ny)||1;
   dStr+=(p===0?'M':' L')+`${(lx+(nx/nLen)*railHalf*side).toFixed(2)} ${(ly+(ny/nLen)*railHalf*side).toFixed(2)}`;
  }
  els.railOut[sIdx].setAttribute('d',dStr);els.railOut[sIdx].setAttribute('stroke-width',railOuter.toFixed(2));
  els.railIn[sIdx].setAttribute('d',dStr);els.railIn[sIdx].setAttribute('stroke-width',railThick.toFixed(2));
 }
}
function startRailFlights(keys,starts){
 if(!RAIL_TRACK_MODE)return startRailFlightsLegacy(keys);
 if(!keys.length)return;
 let speed=+$('fxSpeed').value;
 if(speed<0||matchMedia('(prefers-reduced-motion: reduce)').matches){keys.forEach(k=>railHide.delete(k));paint();playSound('clank');return}
 let img=railSupplyImg(),flyDur=1000,holdDur=0,rollDur=1060;
 keys.forEach(k=>railHide.add(k));paint();
 railPend=keys.length;drawSupply();
 let bc=$('board').getScreenCTM(),srcRect=i=>{let q=img&&document.querySelector('#cubeCounts img.rail[data-i="'+(state.railSupply+keys.length-1-i)+'"]');return q&&q.getBoundingClientRect()},cr0=srcRect(0);
 let rollLayer=$('railRoll');if(!rollLayer){rollLayer=svg('g',{id:'railRoll','pointer-events':'none'});$('tracks').after(rollLayer)}
 let defs=$('railRollDefs')||svg('defs',{id:'railRollDefs'},$('board'));
 keys.forEach((k,i)=>{
  let geom=railEdgeGeom(k);
  if(!geom){railPend=Math.max(0,railPend-1);drawSupply();railHide.delete(k);paint();return}
  let fromCity=starts&&starts[k],fromEnd=fromCity&&(fromCity===geom.a||fromCity===geom.b);
  let rev=fromEnd&&fromCity===geom.b;
  let maskPts=rev?geom.pathPts.slice().reverse():geom.pathPts;
  let wrap=svg('g',{},rollLayer);
  let maskId='railRollMask-'+k.replace('|','_')+'-'+Date.now();
  let mask=svg('mask',{id:maskId,maskUnits:'userSpaceOnUse',x:'0',y:'0',width:'1522',height:'1080'},defs);
  let centerD='M'+maskPts.map(p=>`${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L');
  let maskPath=svg('path',{d:centerD,fill:'none',stroke:'white','stroke-width':'22','stroke-linecap':'butt'},mask);
  let trackG=svg('g',{mask:`url(#${maskId})`,opacity:'0'},wrap);
  drawRailTrack(trackG,geom);
  let ms=buildRailMorphTarget(geom,fromEnd,rev,6);
  let morphEls=createRailMorphEls(wrap,ms.K);
  let totalLen=maskPath.getTotalLength(),initLen=Math.min(totalLen,ms.initLen);
  let cr=srcRect(i)||cr0,x0=1268,y0=303,s0=1.00;
  if(cr&&cr.width>4&&bc){x0=(cr.left+cr.width/2-bc.e)/bc.a;y0=(cr.top+cr.height/2-bc.f)/bc.d}
  let x1=ms.x1,y1=ms.y1,cx=(x0+x1)/2,cy=Math.min(y0,y1)-110;
  maskPath.setAttribute('stroke-dasharray',`${initLen.toFixed(2)} ${totalLen.toFixed(2)}`);
  maskPath.setAttribute('stroke-dashoffset',fromEnd?'0':`${(-(totalLen-initLen)/2).toFixed(2)}`);
  let tok=img&&ms.K===6?svg('image',{href:img,x:-22,y:-12.5,width:44,height:25,opacity:'0'},wrap):null;
  let delay=i*(flyDur+holdDur+rollDur+100);
  railTimers.push(setTimeout(()=>{
    railPend=Math.max(0,railPend-1);drawSupply();
    let t0=performance.now(),burstPlayed=false;
    let tick=now=>{
      if(!wrap.isConnected)return;
      let dt=now-t0;
      if(dt<flyDur){
        let fr=dt/flyDur,e=1-Math.pow(1-fr,2.2),u=1-e;
        let px=u*u*x0+2*u*e*cx+e*e*x1,py=u*u*y0+2*u*e*cy+e*e*y1,lift=1+Math.sin(fr*Math.PI)*0.35,rot=ms.baseAng*e,alphaIn=Math.min(1,fr*10);
        updateRailMorphEls(morphEls,ms,s0,fr,px,py,rot,lift);
        let rb=tok?Math.max(0,1-fr/0.16):0;
        if(rb>0.01){
          tok.setAttribute('transform',`translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${(s0*lift).toFixed(3)})`);
          tok.setAttribute('opacity',(alphaIn*rb).toFixed(3));
          morphEls.g.setAttribute('opacity',(alphaIn*(1-rb*0.7)).toFixed(3));
        }else{
          if(tok)tok.setAttribute('opacity','0');
          morphEls.g.setAttribute('opacity',alphaIn.toFixed(3));
        }
        requestAnimationFrame(tick);return;
      }
      if(dt<flyDur+holdDur){
        updateRailMorphEls(morphEls,ms,s0,1,x1,y1,ms.baseAng,1);
        morphEls.g.setAttribute('opacity','1');
        if(tok)tok.setAttribute('opacity','0');
        trackG.setAttribute('opacity','0');
        requestAnimationFrame(tick);return;
      }
      if(!burstPlayed){burstPlayed=true;if(tok)tok.setAttribute('opacity','0');morphEls.g.setAttribute('opacity','0');trackG.setAttribute('opacity','1');playRailHammer(rollDur)}
      let rdt=dt-flyDur-holdDur,rfr=Math.min(1,rdt/rollDur);
      let curLen=initLen+(totalLen-initLen)*rfr;
      maskPath.setAttribute('stroke-dasharray',`${curLen.toFixed(2)} ${totalLen.toFixed(2)}`);
      maskPath.setAttribute('stroke-dashoffset',fromEnd?'0':`${(-(totalLen-curLen)/2).toFixed(2)}`);
      if(rfr<1)requestAnimationFrame(tick);
      else{wrap.remove();mask.remove();railHide.delete(k);paint()}
    };
    requestAnimationFrame(tick);
  },delay));
 });
}
function startRailFlightsLegacy(keys){if(!keys.length)return;let speed=+$('fxSpeed').value;
 if(speed<0||matchMedia('(prefers-reduced-motion: reduce)').matches){keys.forEach(k=>railHide.delete(k));paint();playSound('clank');return}
 let g=$('flyers'),img=railSupplyImg(),dur=1100;
keys.forEach((k,i)=>{railHide.add(k)});paint();
 railPend=keys.length;drawSupply();let bc=$('board').getScreenCTM(),srcRect=i=>{let q=img&&document.querySelector('#cubeCounts img.rail[data-i="'+(state.railSupply+keys.length-1-i)+'"]');return q&&q.getBoundingClientRect()},cr=srcRect(0),cr0=cr;
 if(cr&&cr.width>4&&bc){   // fly from the counter: a layer over the whole page, because the counter is outside the board
  let L=$('railFly');if(!L){L=el('div',{id:'railFly'},document.body)}
  keys.forEach((k,i)=>{let cr=srcRect(i)||cr0,[tx,ty,ang]=railGeom(k),sx=tx*bc.a+bc.e,sy=ty*bc.d+bc.f,x0=cr.left+cr.width/2,y0=cr.top+cr.height/2,W=44*bc.a,H=25*bc.a,s0=Math.max(.3,cr.width/W),cx=(x0+sx)/2,cy=Math.min(y0,sy)-90,frames=[],N=28;
   for(let q=0;q<=N;q++){let fr=q/N,e=fr*fr*(3-2*fr),a=(1-e)*(1-e),b=2*(1-e)*e,c=e*e;frames.push({transform:`translate(${a*x0+b*cx+c*sx}px,${a*y0+b*cy+c*sy}px) rotate(${ang*e}deg) scale(${s0+(1-s0)*e})`,opacity:Math.min(1,fr*10),offset:fr})}
   let node=el('img',{src:img,style:`position:fixed;left:${-W/2}px;top:${-H/2}px;width:${W}px;height:${H}px;pointer-events:none;z-index:60`},L),delay=i*700;
   node.animate(frames,{duration:dur,delay,easing:'linear',fill:'both'});
   railTimers.push(setTimeout(()=>{railPend=Math.max(0,railPend-1);drawSupply()},delay));railTimers.push(setTimeout(()=>{playSound('clank');railHide.delete(k);node.remove();paint()},delay+dur))});return}
 railPend=0;drawSupply();
 keys.forEach((k,i)=>{let [tx,ty,ang]=railGeom(k),[ox,oy]=[760,520],cx=(ox+tx)/2,cy=Math.min(oy,ty)-150,P=[],cum=[0];
  for(let n=0;n<=60;n++){let u=n/60,a=(1-u)*(1-u),b=2*(1-u)*u,c=u*u;P.push([a*ox+b*cx+c*tx,a*oy+b*cy+c*ty]);if(n)cum.push(cum[n-1]+Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]))}
  let frames=[],N=28;for(let q=0;q<=N;q++){let fr=q/N,d=fr*cum[60],m=1;while(m<60&&cum[m]<d)m++;let w=cum[m]>cum[m-1]?(d-cum[m-1])/(cum[m]-cum[m-1]):0,x=P[m-1][0]+(P[m][0]-P[m-1][0])*w,y=P[m-1][1]+(P[m][1]-P[m-1][1])*w;frames.push({transform:`translate(${x}px,${y}px) rotate(${ang*fr}deg) scale(${3+(1-3)*fr})`,opacity:Math.min(1,fr*12),offset:fr})}
  let node=img?svg('image',{href:img,x:-22,y:-12.5,width:44,height:25},g):svg('rect',{x:-22,y:-6,width:44,height:12,fill:'#5a3a1a'},g),delay=i*700;
  node.animate(frames,{duration:dur,delay,easing:'linear',fill:'both'});
  railTimers.push(setTimeout(()=>{playSound('clank');railHide.delete(k);node.remove();paint()},delay+dur))})}
function startPawnFlights(list){if(!list.length)return;let L=document.getElementById('pawnFly');if(!L){L=document.createElementNS(NS,'g');L.id='pawnFly';L.style.pointerEvents='none';$('flyers').parentNode.appendChild(L)}
 for(let m of list){let how=m.how||(EDGES.has(edgeKey(m.fc,m.tc))?'carriage':state.rails.length&&railPath(m.fc,m.tc)?'train':C[m.fc].port&&C[m.tc].port?'ship':'carriage');let pts=[m.from];
  if(how==='train'){let path=railPath(m.fc,m.tc);if(path)for(let k of path.slice(1,-1))pts.push([C[k].x,C[k].y-4])}
  pts.push(m.to);let raw=[];
  if(how==='ship'){let [x0,y0]=m.from,[x1,y1]=m.to,len=Math.hypot(x1-x0,y1-y0),mx=(x0+x1)/2,my=(y0+y1)/2-Math.min(120,len*.22);for(let u=0;u<=40;u++){let t=u/40,a=(1-t)*(1-t),b=2*(1-t)*t,c=t*t;raw.push([a*x0+b*mx+c*x1,a*y0+b*my+c*y1])}}else{for(let u=0;u<pts.length-1;u++)for(let t=0;t<20;t++)raw.push([pts[u][0]+(pts[u+1][0]-pts[u][0])*t/20,pts[u][1]+(pts[u+1][1]-pts[u][1])*t/20]);raw.push(m.to)}
  let cum=[0];for(let u=1;u<raw.length;u++)cum.push(cum[u-1]+Math.hypot(raw[u][0]-raw[u-1][0],raw[u][1]-raw[u-1][1]));let total=cum[cum.length-1]||1,frames=[],N=36;
  for(let q=0;q<=N;q++){let d=q/N*total,k=1;while(k<raw.length-1&&cum[k]<d)k++;let w=cum[k]>cum[k-1]?(d-cum[k-1])/(cum[k]-cum[k-1]):0,x=raw[k-1][0]+(raw[k][0]-raw[k-1][0])*w,y=raw[k-1][1]+(raw[k][1]-raw[k-1][1])*w;frames.push({transform:`translate(${x}px,${y}px)`,offset:q/N})}
  let g=svg('g',{},L);drawPawn(g,0,0,state.players[m.i].role,null,m.i===state.active&&state.phase!=='setup');let dur=Math.max(650,Math.min(2200,500+total*(how==='ship'?2.4:2)));
  let old=pawnFlights.get(m.i);if(old){clearTimeout(old.t);old.g.remove()}
  g.animate(frames,{duration:dur,easing:'linear',fill:'both'});let t=setTimeout(()=>{pawnFlights.delete(m.i);g.remove();pawnFlying.delete(m.i);paint()},dur+20);pawnFlights.set(m.i,{g,t})}
 paint()}
function stopPawnFlights(){for(let f of pawnFlights.values()){clearTimeout(f.t);f.g.remove()}pawnFlights.clear();pawnFlying.clear()}
function commit(resolved,n,remote){let before=state;state=n;if($('remoteNote'))showRemoteNote(null);commands.push(resolved);if(REVEALS.has(resolved.type)||state.status!=='playing'||(Net.active&&!Net.isHost))history=[];else{let fresh=state.log.slice(before.log.length);history.push({state:before,commands:commands.length-1,label:fresh[fresh.length-1]||resolved.type});if(history.length>60)history.shift()}selectedCards=[];let pm=pawnMoves(before,resolved.type),nr=state.rails.filter(k=>!before.rails.includes(k));if(+$('fxSpeed').value>=0)nr.forEach(k=>railHide.add(k));let nrs=state.research.filter(c=>!before.research.includes(c));if(+$('fxSpeed').value>=0)nrs.forEach(c=>microHide.add(c));let nw=before.phase==='setup'||state.phase==='setup'||!bmOn||+$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches?[]:Object.keys(state.water).flatMap(r=>Array(Math.max(0,state.water[r]-before.water[r])).fill(r));nw.forEach(r=>waterHide.set(r,(waterHide.get(r)||0)+1));waterPend=nw.length;{let f0=state.fx&&state.fx[0];if(f0&&f0.pre&&!cubeView&&!fxCurrent&&!fxQueue.length&&+$('fxSpeed').value>=0&&!matchMedia('(prefers-reduced-motion: reduce)').matches)cubeView=f0.pre}   // show the cubes as they were until the animation brings the new ones in
if(resolved.type==='draw')drawQuietAt=performance.now();recompute();render();autosave();notice(state.status==='playing'?(remote?state.log[state.log.length-1]:'Done.'):state.status);if(['treat','sttreat','htreat'].includes(resolved.type))tinyClick();if(MOVES.has(resolved.type)){let mi=resolved.seat??before.active,fc=before.players[mi]&&before.players[mi].city,tc=state.players[mi]&&state.players[mi].city,railStep=resolved.type==='carriage'&&fc&&tc&&state.rails.includes(edgeKey(fc,tc));playSound(resolved.type==='train'||railStep?'train':'move')}if(!nw.length&&Object.keys(state.water).some(r=>state.water[r]>before.water[r]))playSound('water');if(before.phase!=='setup'&&COLORS.some(c=>state.hospitals[c]&&state.hospitals[c]!==before.hospitals[c]))playHospitalBuild();if(+$('fxSpeed').value>=0)for(let f of state.fx||[])if(f.kind==='playerDraw'&&f.cards){let st=drawHide.get(f.seat)||new Set();for(let k of f.cards)if(state.players[f.seat].hand.includes(k))st.add(k);if(st.size)drawHide.set(f.seat,st)}if(drawHide.size)render();let railStarts={};if(nr.length){let ap=before.players[resolved.seat??before.active];if(resolved.type==='build'){if(ap&&!ap.city2){if(resolved.to)railStarts[edgeKey(ap.city,resolved.to)]=ap.city;if(resolved.to&&resolved.to2)railStarts[edgeKey(resolved.to,resolved.to2)]=resolved.to}}else if(resolved.type==='stbuild'){if(ap&&resolved.to)railStarts[edgeKey(ap.city,resolved.to)]=ap.city}else{let prevEnd=null;for(let k of nr){let [a,b]=k.split('|');if(ap&&(ap.city===a||ap.city===b))railStarts[k]=ap.city;else if(prevEnd&&(prevEnd===a||prevEnd===b))railStarts[k]=prevEnd;else railStarts[k]=a;prevEnd=railStarts[k]===a?b:a}}}queueFx(state.fx);animAfterFx(()=>{startPawnFlights(pm);startRailFlights(nr,railStarts);startWaterFlights(nw);nrs.forEach(c=>{if(microHide.has(c)&&!fxDoneMicro.has(c))flyMicro(c)})});{let was=new Set(fullHands(before));let extra=fullNow().filter(i=>!was.has(i)&&state.status==='playing').map(i=>({kind:'handLimit',seat:i,count:state.players[i].hand.length,limit:handLimit(state.players[i])}));if(extra.length&&!bmOn)queueFx(extra)}if(n.status==='playing'&&n.phase==='actions'&&n.actions===0&&n.players[n.active]?.role==='nurse'&&n.prevention===null&&!fullNow().length&&resolved.type!=='nurse'&&mine(n.active)&&(before.actions>0||fullHands(before).length>0||before.players[n.active]?.city!==n.players[n.active]?.city)){let go=()=>{if(!nurseNeedsPlace()||document.querySelector('dialog[open]'))return;if(busy||fxCurrent||fxQueue.length||pawnFlying.size||railHide.size||waterHide.size){setTimeout(go,120);return}perform({type:'nurse'})};animAfterFx(go)}if(state.status==='playing'&&state.phase!=='setup'&&before.phase!=='setup'&&before.active!==state.active&&(fxCurrent||fxQueue.length)){holdActive=before.active;render();releaseHold()}if(state.status==='playing'&&state.phase!=='setup'&&(before.active!==state.active||before.phase==='setup')){if(fxCurrent||fxQueue.length)turnFlash=true;else flashActive()}}
// Hospital overrun caused by an Infection card or Epidemic: before asking where the patients flee, play what led to it
// (the card, the cube arriving, the "Hospital overrun" alert). The real result then skips those steps and only slides the patients out.
let fxSkip=0;
// Which purification token protects a city is never an interesting choice, so the game plays out every option
// and uses the one that leads to the fewest outbreaks, then the fewest cubes on the board.
function bestToken(cmd,choices,options){let best=null,bs=Infinity;
 // play every option through (so outbreak chains are weighed) and keep the one with the fewest outbreaks and cubes; when outcomes are equal, take the token from the region with the most (counting tokens already spent earlier in this same step)
 let left=o=>(state.water[o]||0)-choices.filter(x=>x===o).length;
 for(let o of options){let ch=choices.concat([o]),n=null;for(let g=0;g<300&&!n;g++){try{n=transact(state,{...cmd,choices:ch})}catch(e){if(!e.needChoice)break;let pc=e.needChoice.patients,op=e.needChoice.options;if(pc){let bi=0;pc.crowd.forEach((v,i)=>{if(v<pc.crowd[bi])bi=i});ch.push(op[bi])}else ch.push(op[0])}}
  let sc=n?(n.status==='playing'?0:1e6)+n.outbreaks*1000+Object.values(n.cubes).reduce((a,c)=>a+COLORS.reduce((b,k)=>b+c[k],0),0):1e9;
  if(sc<bs||(sc===bs&&left(o)>left(best))){bs=sc;best=o}}
 return best??options[0]}
async function previewOverrun(cmd,choices){let ch=choices.slice(),n=null;
 for(let g=0;g<300&&!n;g++){try{n=transact(state,{...cmd,choices:ch})}catch(e){if(!e.needChoice)return;let pc=e.needChoice.patients,o=e.needChoice.options;if(pc){let bi=0;pc.crowd.forEach((v,i)=>{if(v<pc.crowd[bi])bi=i});ch.push(o[bi])}else ch.push(o[0])}}
 if(!n)return;let fx=n.fx||[],ov=fx.findIndex(f=>f.kind==='overrun');if(ov<0)return;
 let pre=fx.slice(0,ov+1).filter(f=>!(f.kind==='infection'&&f.city===skipInfFx)&&!(f.kind==='epidemic'&&f.city===skipEpi)).map(f=>({...f,preview:true}));
 let last=pre[pre.length-1];pre[pre.length-1]={...last,after:last.pre};
 queueFx(pre);await new Promise(r=>{let w=()=>(fxCurrent||fxQueue.length)?setTimeout(w,80):r();w()});
 cubeView=JSON.parse(JSON.stringify(fx[ov].pre));paint();fxSkip=ov}
async function perform(cmd){if(busy){if(cmd.type==='event')notice('Another step is still in progress — try the Event again in a moment.',true);return false}dismissHandAlert();busy=true;deciderSeat=cmd.seat??state.active;let choices=[],patientAuto=null,ovShown=false,blkShown=false;try{while(true){try{let resolved={...cmd,choices},n=transact(state,resolved);if(Net.active){let r=await Net.submit(resolved);if(!r.ok){notice(r.error,true);return false}if(bmOn){mode='';selectedCards=[];render()}return true}mode='';selectedCards=[];commit(resolved,n,false);return true}catch(e){if(!e.needChoice){notice(e.message,true);return false}if(e.needChoice.block&&e.needChoice.options.every(o=>R[o])){choices.push(bestToken(cmd,choices,e.needChoice.options));continue}{let nb=e.needChoice.block,dk=state.infectionDeck;
if(nb&&cmd.type==='infect'&&!skipInfFx&&nb===(state.revealed&&state.revealed.length?state.revealed[0]:state.infectionFromBottom?dk[dk.length-1]:dk[0])){skipInfFx=nb;let pf={kind:'infection',city:nb,blocked:[{city:nb,by:'water',n:1}],preview:true};queueFx([pf]);if(Net.active)Net.hint({fx:pf})}
else if(nb&&cmd.type==='epidemic'&&!skipEpi&&nb===dk[dk.length-1]){skipEpi=nb;let ri=Math.min(6,state.rateIndex+1),pf={kind:'epidemic',city:nb,rate:RATE[ri],rateIndex:ri,blocked:[{city:nb,by:'water',n:1}],preview:true};queueFx([pf]);if(Net.active)Net.hint({fx:pf})}}let pcm=e.needChoice.patients;if(pcm&&pcm.kind==='flee'&&(cmd.type==='infect'||cmd.type==='epidemic')&&!ovShown&&+$('fxSpeed').value>=0){ovShown=true;await previewOverrun(cmd,choices)}if(pcm&&patientAuto===null){let m=await choose(pcm.kind==='flee'?'Hospital overrun: how should the patients flee?':'Move patients: how should they move?',['auto','manual'],['Move all patients automatically (avoiding crowding)','Choose their cities myself'],false,null);if(m===null){skipInfFx=null;skipEpi=null;if(fxSkip){fxSkip=0;cubeView=null;paint()}notice('Cancelled — nothing changed.');return false}patientAuto=m==='auto'}if(pcm&&patientAuto){let bi=0;pcm.crowd.forEach((v,i)=>{if(v<pcm.crowd[bi])bi=i});choices.push(e.needChoice.options[bi]);continue}if(e.needChoice.options.length===1){choices.push(e.needChoice.options[0]);continue}let nc=cmd.type==='ttswap',op=e.needChoice.options,lb=e.needChoice.labels;if(nc&&op[0]==='keep'){op=op.slice(1);lb=lb&&lb.slice(1)}let tSeat=e.needChoice.seat,cardArg=cmd.type==='event'&&EVENTS[cmd.card]?cmd.card:null,a;if(tSeat!=null&&Net.active&&!mine(tSeat)){a=await chooseSeat(tSeat,{title:e.needChoice.description,options:op,labels:lb,noCancel:nc,card:cardArg,edgeFrom:e.needChoice.edgeFrom||null,nurse:!!e.needChoice.nurse})}else{ceFrom=e.needChoice.edgeFrom||null;nursePick=!!e.needChoice.nurse;a=await choose(e.needChoice.description,op,lb,nc,cardArg);ceFrom=null;nursePick=false;paint()}if(a===null){skipInfFx=null;skipEpi=null;if(fxSkip){fxSkip=0;cubeView=null;paint()}notice('Cancelled — nothing changed.');return false}choices.push(a)}}}finally{busy=false;deciderSeat=null;if(cmd.type==='infect'||cmd.type==='epidemic'){if(Net.active)setTimeout(()=>{skipInfFx=null;skipEpi=null},4000);else{skipInfFx=null;skipEpi=null}}}}

/* ---------- reveal & alert overlay ---------- */
const fxDoneMicro=new Set();let fxQueue=[],fxTimer=null,fxCurrent=null,turnFlash=false;const MOVES=new Set(['carriage','train','ship','start']);
// Card pictures: assets/city_cards/city_<name>, infection_cards/infection_<name>, event_cards/event_<name>.
// File names match the game's own names: city_<city-name>, infection_<city-name>, event_<event_key>, role_<role_key>.
const smallCache=new Map();
// shrinking a big card picture straight to a tiny size makes shimmering (moire) patterns: halve it step by step into a small copy first
function smallArt(url,w,onReady){let c=smallCache.get(url);if(c&&c.url)return c.url;if(!c){c={cbs:[]};smallCache.set(url,c);let im=new Image();im.crossOrigin='anonymous';im.onload=()=>{try{let cw=im.naturalWidth,ch=im.naturalHeight,src=im;while(cw/2>=w){let cv=document.createElement('canvas');cw=Math.round(cw/2);ch=Math.round(ch/2);cv.width=cw;cv.height=ch;let cx=cv.getContext('2d');cx.imageSmoothingQuality='high';cx.drawImage(src,0,0,cw,ch);src=cv}let cv=document.createElement('canvas');cv.width=w;cv.height=Math.round(w*im.naturalHeight/im.naturalWidth);let cx=cv.getContext('2d');cx.imageSmoothingQuality='high';cx.drawImage(src,0,0,cv.width,cv.height);c.url=cv.toDataURL('image/jpeg',.9);for(let f of c.cbs)f(c.url)}catch(e){c.failed=true}};im.onerror=()=>{c.failed=true};im.src=url}if(onReady)c.cbs.push(onReady);return null}
function cardArt(k,landscape){
 if(C[k]){let s=slug(C[k].name),names=[s];
  for(let n of names){let a=asset((landscape?'infection_cards/infection_':'city_cards/city_')+n);if(a)return a}
  return asset((landscape?'cards/infection/':'cards/player/')+s)}
 if(EVENTS[k])return asset('event_cards/event_'+k)||asset('cards/events/'+slug(EVENTS[k]));
 if(String(k).startsWith('role:')){let r=k.slice(5);return asset('role_cards/role_'+r)}
 if(String(k).startsWith('epidemic'))return asset('tokens/epidemia_card')||asset('cards/epidemic');
 return null}
function genericFace(box,k,landscape){let color=C[k]?C[k].color:EVENTS[k]?'event':'epidemic';el('div',{className:'band '+color},box);el('div',{className:'kind',textContent:landscape?'Infection':C[k]?'City · '+DISEASES[C[k].color]:EVENTS[k]?'Event':'Epidemic'},box);el('div',{className:'nm',textContent:cardName(k)},box);if(EVENTS[k])el('div',{className:'kind',textContent:EVENT_TEXT[k],style:'text-transform:none;letter-spacing:0;font-size:10px'},box)}
function cardFace(k,landscape){let box=el('div',{className:'bigCard'+(landscape?' landscape':'')});let src=cardArt(k,landscape);
 if(src){box.classList.add('art');let im=el('img',{src,alt:cardName(k)},box);im.onerror=()=>{im.remove();box.classList.remove('art');genericFace(box,k,landscape)};return box}
 genericFace(box,k,landscape);return box}
// ---------- prevented infections ----------
let epiIconSeq=0;
function epiIcon(sz=28){let id='epiRim_'+(++epiIconSeq),s=svg('svg',{class:'ico',viewBox:'0 0 64 64','aria-hidden':'true',style:`display:block;flex:none;width:${sz}px;height:${sz}px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))`});
 s.innerHTML=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffefa8"/><stop offset="50%" stop-color="#c9932c"/><stop offset="100%" stop-color="#6b460a"/></linearGradient></defs><circle cx="32" cy="32" r="29" fill="#5e130c" stroke="url(#${id})" stroke-width="5"/><g fill="none" stroke="#f6d57a" stroke-width="4.2" stroke-linecap="round"><circle cx="32" cy="22" r="9.5"/><circle cx="23.5" cy="37" r="9.5"/><circle cx="40.5" cy="37" r="9.5"/></g><circle cx="32" cy="32" r="4.5" fill="#5e130c" stroke="#f6d57a" stroke-width="2.5"/>`;
 return s}
function defeatIcon(sz=40){let s=svg('svg',{class:'ico',viewBox:'0 0 64 64','aria-hidden':'true',style:`display:block;flex:none;width:${sz}px;height:${sz}px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))`});
 s.innerHTML='<circle cx="32" cy="32" r="28" fill="#4f1410" stroke="#755b43" stroke-width="5"/><path d="M32 16v20M32 45v3" stroke="#eadcc8" stroke-width="5.5" stroke-linecap="round"/>';
 return s}
function blockedNote(f,b){let box=el('div',{className:'blocked'},b);
 let all=f.blocked.reduce((a,x)=>a+x.n,0),one=f.kind==='infection'&&f.blocked.every(x=>x.city===f.city),hd=el('div',{className:'bhead'},box);
 el('img',{src:tokenImg(f.blocked.every(x=>x.by==='nurse'||x.by==='prevention')?'prevention':'purification'),alt:''},hd);
 hd.append(one?'Infection Prevented':all+' Cubes Prevented');
 for(let x of f.blocked){let p=el('p',{className:'goldSub',style:'margin:6px 0 0;text-align:center'},box);el('strong',{textContent:C[x.city].name+(x.n>1?' ×'+x.n:'')},p);
  p.append(x.by==='water'?' · Purification token':' · Prevention token')}}
function showBlocked(list){if(+$('fxSpeed').value<0||matchMedia('(prefers-reduced-motion: reduce)').matches)return;let g=$('flyers'),t0=0;
 list.forEach(x=>{let c=C[x.city],img=tokenImg(x.by==='water'?'purification':'prevention'),grp=document.createElementNS(NS,'g'),cnt=x.by==='water'?(x.n||1):1;grp.setAttribute('class','shield');
  let ring=document.createElementNS(NS,'circle');ring.setAttribute('cx',c.x);ring.setAttribute('cy',c.y);ring.setAttribute('r',18);ring.setAttribute('fill','none');ring.setAttribute('stroke',x.by==='water'?'#d9a400':'#e07aa6');ring.setAttribute('stroke-width',4);grp.appendChild(ring);
  let im=document.createElementNS(NS,'image');im.setAttribute('href',img);im.setAttribute('x',c.x-18);im.setAttribute('y',c.y-46);im.setAttribute('width',36);im.setAttribute('height',36);grp.appendChild(im);g.appendChild(grp);
  let d=t0;ring.animate([{r:14,opacity:1},{r:44,opacity:0}],{duration:1100,delay:d,iterations:2,fill:'both'});
  im.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)',offset:.25},{opacity:1,offset:.7},{opacity:0,transform:'translateY(-10px)'}],{duration:1900,delay:d,fill:'both'}).onfinish=()=>grp.remove();
  for(let k=0;k<cnt;k++){let dk=d+k*480;railTimers.push(setTimeout(()=>playSound('blocked'),dk))}t0+=cnt*480})}
let skipInfFx=null,skipEpi=null;   // the drawn card was already shown before the water-token question
function queueFx(list){let speed=+$('fxSpeed').value;list=list||[];if(fxSkip&&!list.some(f=>f.preview)){list=list.slice(fxSkip);fxSkip=0;if(list[0]&&list[0].kind==='overrun')list[0]={...list[0],noBox:true}}if(skipInfFx&&!list.some(f=>f.preview)){let i=list.findIndex(f=>f.kind==='infection'&&f.city===skipInfFx);if(i>=0){let g=list[i];list=list.filter((_,k)=>k!==i);waterKeepAdd(g);setTimeout(()=>waterRelease(g),0)}skipInfFx=null}if(skipEpi&&!list.some(f=>f.preview)){let i=list.findIndex(f=>f.kind==='epidemic'&&f.city===skipEpi);if(i>=0){let g=list[i];list=list.filter((_,k)=>k!==i);waterKeepAdd(g);setTimeout(()=>waterRelease(g),0)}skipEpi=null}for(let f of list)if(f.blocked)waterKeepAdd(f);if(!trackView){let o=list.find(f=>f.kind==='outbreak'),e=list.find(f=>f.kind==='epidemic');if(o||e){trackView={o:o?o.count-1:state.outbreaks,r:e&&e.rateIndex!=null?Math.max(0,e.rateIndex-1):state.rateIndex};paint()}}if(list.length&&list[0].pre&&!cubeView&&!fxCurrent&&!fxQueue.length){cubeView=list[0].pre;paint()}for(let f of list){if(f.kind==='epidemic'||f.kind==='outbreak'||f.kind==='end'||f.kind==='handLimit'||f.blocked){fxQueue.push(f);continue}if(speed>=0)fxQueue.push(f);else if(f.after)fxQueue.push({...f,silent:true})}let held=list.filter(f=>infAnim(f,speed));if(held.length){held.forEach(f=>infPending.push(f.city));paint()}if(!fxCurrent)nextFx()}
let trackView=null;
function shownOut(){return trackView?trackView.o:state.outbreaks}function shownRate(){return trackView?trackView.r:state.rateIndex}
let turnPopTimer=null;
function flashActive(){if(!Net.active||mine(state.active))playSound('turn');if(state.status!=='playing'||state.phase==='setup')return;let q=state.players[state.active];if(!q)return;pingBase={key:beatKey(),actions:state.actions};pawnPing(state.active)}
let pingBase=null;setInterval(()=>{if(pingBase&&state.status==='playing'&&state.phase==='actions'&&beatKey()===pingBase.key&&state.actions===pingBase.actions&&!fxCurrent&&!busy&&!document.querySelector('dialog[open]')&&!document.hidden)pawnPing(state.active)},5000);   // until the player takes an action, repeat the pawn jump (no sound) every 5 seconds
// Pawn attention jump (start of turn, idle reminder, space bar, compass tap): tall double hop using explicit SVG translate for Safari.
let pawnJump=new Map(),pawnJumpRaf=0;
function tickPawnJumps(now){pawnJumpRaf=0;let P=$('pieces');if(!P){pawnJump.clear();return}for(let [i,t0] of [...pawnJump]){let elMs=now-t0;if(elMs<0)continue;let u=elMs/900,b=P.querySelector('[data-pawn-body="'+i+'"]'),sh=P.querySelector('[data-pawn-shadow="'+i+'"]');if(u>=1||!state.players[i]||pawnFlying.has(i)){pawnJump.delete(i);if(b)b.removeAttribute('transform');if(sh)sh.setAttribute('opacity','0');continue}let h=u<.54?Math.sin(u/.54*Math.PI)*42:u<.96?Math.sin((u-.54)/.42*Math.PI)*22:0;if(b)b.setAttribute('transform','translate(0,'+(-h).toFixed(2)+')');if(sh){if(h>.5){let s=Math.max(.42,1-h/60);sh.setAttribute('rx',(11*s).toFixed(1));sh.setAttribute('ry',(3.8*s).toFixed(1));sh.setAttribute('opacity',(0.12+0.22*s).toFixed(2))}else sh.setAttribute('opacity','0')}}if(pawnJump.size)pawnJumpRaf=requestAnimationFrame(tickPawnJumps)}
function pawnPing(i,delay=0){if(matchMedia('(prefers-reduced-motion: reduce)').matches||+$('fxSpeed').value<0||!bmOn||!state.players[i]||pawnFlying.has(i))return;pawnJump.set(i,performance.now()+delay);if(!pawnJumpRaf)pawnJumpRaf=requestAnimationFrame(tickPawnJumps)}
let hospJump=new Map(),hospJumpRaf=0;
function tickHospJumps(now){hospJumpRaf=0;let P=$('pieces');if(!P){hospJump.clear();return}for(let [c,t0] of [...hospJump]){let elMs=now-t0;if(elMs<0)continue;let u=elMs/900,b=P.querySelector('[data-hosp-body="'+c+'"]'),sh=P.querySelector('[data-hosp-shadow="'+c+'"]');if(u>=1||!state.hospitals[c]){hospJump.delete(c);if(b)b.removeAttribute('transform');if(sh)sh.setAttribute('opacity','0');continue}let h=u<.54?Math.sin(u/.54*Math.PI)*42:u<.96?Math.sin((u-.54)/.42*Math.PI)*22:0;if(b)b.setAttribute('transform','translate(0,'+(-h).toFixed(2)+')');if(sh){if(h>.5){let s=Math.max(.42,1-h/60);sh.setAttribute('rx',(11*s).toFixed(1));sh.setAttribute('ry',(3.8*s).toFixed(1));sh.setAttribute('opacity',(0.12+0.22*s).toFixed(2))}else sh.setAttribute('opacity','0')}}if(hospJump.size)hospJumpRaf=requestAnimationFrame(tickHospJumps)}
function hospitalPing(c,delay=0){if(matchMedia('(prefers-reduced-motion: reduce)').matches||+$('fxSpeed').value<0||!bmOn||!state.hospitals[c])return;hospJump.set(c,performance.now()+delay);if(!hospJumpRaf)hospJumpRaf=requestAnimationFrame(tickHospJumps)}
// When a draw puts someone over the hand limit, the hand-limit popup has its own sound; the card sounds stay quiet so there is only one.
let drawQuietAt=0;   // when a draw is under way that puts someone over the hand limit
function drawSound(){if(quietDraw()){drawQuietAt=0;playSound('blocked')}else playSound('draw')}
function quietDraw(){return !!state&&state.status==='playing'&&state.players.some(p=>p.hand.length>handLimit(p))}
function nextFx(){clearTimeout(fxTimer);let box=$('fx');box.replaceChildren();box.className='';let done=fxCurrent;if(done&&done.kind==='epidemic'){epiHoldUntil=Math.max(epiHoldUntil,performance.now()+1000);clearTimeout(epiHoldTimer);epiHoldTimer=setTimeout(positionPawnPanel,1020)}let waterWait=done&&done._wk?waterRelease(done):0;if(done&&done.kind==='playerDraw'&&done.cards&&drawHide.has(done.seat)){let st=drawHide.get(done.seat),slid=false;for(let k of done.cards){if(st.delete(k)){slideIn.set(k,performance.now());slid=true}}if(slid)drawSound();if(!st.size)drawHide.delete(done.seat);if(holdActive==null||holdActive!==done.seat)render()}if(done&&done.kind==='research'){fxDoneMicro.add(done.color);flyMicro(done.color)}if(done&&done.after)applyCubes(done.after,done,waterWait);if(done&&done.blocked&&!done.badged)showBlocked(done.blocked);fxCurrent=fxQueue.shift()||null;if(!fxCurrent&&infPending.length){infPending=[];paint()}
 while(fxCurrent&&fxCurrent.silent){applyCubes(fxCurrent.after,null);fxCurrent=fxQueue.shift()||null}
 updateStatus();
 if(fxCurrent&&fxCurrent.kind==='playerDraw'&&fxCurrent.start&&!fxCurrent.intro&&state.active===fxCurrent.seat&&+$('fxSpeed').value>=0){fxCurrent.intro=true;fxQueue.unshift(fxCurrent);fxCurrent={kind:'turnIntro'}}
 if(fxCurrent&&fxCurrent.kind==='turnIntro'){holdActive=null;turnFlash=false;render();flashActive();fxTimer=setTimeout(nextFx,2300);return}
 if(fxCurrent&&fxCurrent.kind==='outbreak'&&!fxCurrent.cubeIn&&!fxCurrent.from&&done&&(done.kind==='infection'||done.kind==='epidemic')&&done.city===fxCurrent.city&&+$('fxSpeed').value>=0&&document.getElementById('infFx')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){fxCurrent.cubeIn=true;fxQueue.unshift(fxCurrent);fxCurrent={kind:'cubeIn',city:fxCurrent.city,color:fxCurrent.color}}
 if(fxCurrent&&fxCurrent.kind==='cubeIn'){{let k=fxCurrent.color,co=counterPt(k);if(co){supDeparted[k]=(supDeparted[k]||0)+1;drawSupply();setTimeout(()=>{supDeparted[k]=Math.max(0,(supDeparted[k]||0)-1);drawSupply()},900)}phantomCube(fxCurrent.city,fxCurrent.city,k,co?[co[0],co[1]]:INF_EDGE(fxCurrent.city))}fxTimer=setTimeout(()=>{infFxEnd(true);nextFx()},980);return}
 if(fxCurrent&&done&&done.kind!=='gap'&&done.kind!=='cubeIn'&&fxCurrent.kind!=='gap'&&+$('fxSpeed').value>=0&&!(fxCurrent.kind==='outbreak'&&fxCurrent.chainTotal>1&&fxCurrent.chainIndex>1)){fxQueue.unshift(fxCurrent);fxCurrent={kind:'gap'}}
 if(fxCurrent&&fxCurrent.kind==='gap'){let w=()=>{if(flyTarget||waterHide.size)fxTimer=setTimeout(w,80);else fxTimer=setTimeout(nextFx,flyWas?450:600)},flyWas=!!(flyTarget||waterHide.size);if(flyWas)w();else fxTimer=setTimeout(nextFx,600);return}
 if(!fxCurrent){if(drawHide.size){drawSound();for(let st of drawHide.values())for(let k of st)if(!noSlide.has(k))slideIn.set(k,performance.now());for(let k of noSlide)drawClose.set(k,performance.now());drawHide.clear();drawGap.clear();noSlide.clear();if(holdActive==null)render()}if(trackView){trackView=null;paint()}settleCubes();releaseHold();{let q=afterFx;afterFx=[];q.forEach(fn=>fn())}if(holdActive==null)render();if(turnFlash){turnFlash=false;if(holdActive==null)flashActive()}return}let f=fxCurrent;if(trackView&&(f.kind==='outbreak'||f.kind==='epidemic')){if(f.kind==='outbreak')trackView.o=f.count;else if(f.rateIndex!=null)trackView.r=f.rateIndex;paint();if(f.kind==='outbreak')markerAlert('out',f.count);else if(f.rateIndex!=null)markerAlert('rate',f.rateIndex)}f=fxCurrent;if(f.kind==='outbreak'&&f.chainTotal>1&&f.chainIndex>1){let wait=()=>{if(flyTarget)fxTimer=setTimeout(wait,80);else nextFx()};wait();return}let speed=+$('fxSpeed').value,dur=3000,b=el('div',{className:'fxBox'},box);
 if(f.kind==='playerDraw'&&f.start&&state.active===f.seat){holdActive=null;turnFlash=false;render();if(!f.intro)flashActive()}
 if(f.kind==='playerDraw'&&bmOn&&speed>=0&&f.cards&&f.cards.length&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&$('board').getScreenCTM()){b.remove();drawCardsFlight(f,speed);return}
 if(f.kind==='playerDraw'){let who=el('div',{className:'fxWho'},b);pawnIcon(state.players[f.seat].role,who,26);el('span',{textContent:plabel(f.seat)+' draws'},who);let row=el('div',{className:'fxRow'},b);for(let k of f.cards)row.appendChild(cardFace(k));dur=3500;if(!f.cards.some(k=>String(k).startsWith('epidemic')))drawSound()}
 else if(infAnim(f,speed)){b.remove();infCardFlight(f);if(f.blocked||f.kind==='epidemic'){f.badged=true;let hold=(f.blocked?3200:2400)*Math.max(1,speed>0?speed:1);infBadgeTimer=setTimeout(()=>infBadge(f),800);fxTimer=setTimeout(()=>{infBadgeOut();nextFx();if(!flyTarget)infFxEnd(true)},800+hold)}else fxTimer=setTimeout(nextFx,1500*(speed>0?speed:1));return}
 else if(f.kind==='infection'){b.classList.add('fxInf');el('div',{className:'fxWho'},b).textContent='Infect '+C[f.city].name;b.appendChild(cardFace(f.city,true));dur=f.blocked?5000:3000;playSound('draw')}
 else if(f.kind==='handLimit'){let q=state.players[f.seat],over=f.count-f.limit;let card=el('div',{className:'hlFx'},b),top=el('div',{className:'hlTop'},card),pw=roleAsset('pawns/pawn-',q.role);if(pw)el('img',{src:pw,alt:'',className:'hlPawn'},top);else pawnIcon(q.role,top,22);top.append(plabel(f.seat)+': Discard '+over+' card'+(over>1?'s':''));el('span',{className:'hlBadge',textContent:f.count+' / '+f.limit},top);el('div',{className:'hlSub',textContent:'Click a card in hand, or play an Event.'},card);dur=4500;playSound('blocked')}
 else if(f.kind==='research'){playSound('research');let col=DISEASE[f.color],nm={black:'Malaria',yellow:'Yellow fever',red:'Typhus',blue:'Cholera'}[f.color],a=el('div',{className:'alert cure',style:'--dc:'+col},b);el('div',{className:'cureRays'},a);let conf=el('div',{className:'confetti'},a);for(let i=0;i<46;i++){let ang=Math.random()*Math.PI*2,d=110+Math.random()*190,s=el('i',{},conf);s.style.cssText='--x:'+Math.round(Math.cos(ang)*d)+'px;--y:'+Math.round(Math.sin(ang)*d*.8-40)+'px;--r:'+Math.round(Math.random()*720-360)+'deg;--c:'+['#ffd54a',col,'#fff3c4',col,'#e8a317'][i%5]+';animation-delay:'+(Math.random()*.25).toFixed(2)+'s;width:'+(6+Math.random()*6|0)+'px;height:'+(9+Math.random()*8|0)+'px'}let tk=tokenImg('research-'+f.color)||asset('tokens/research-'+f.color);if(tk)el('img',{className:'cureTok',src:tk},a);el('h3',{textContent:nm+' researched!'},a);dur=3800}
 else if(f.kind==='epidemic'){let a=el('div',{className:'alert goldAlert'},b),h=el('h3',{className:'goldTitle'},a);h.appendChild(epiIcon(34));h.append('Epidemic');let row=el('div',{className:'fxRow',style:'justify-content:center;margin:10px 0 4px'},a);row.appendChild(cardFace('epidemic_0'));row.appendChild(cardFace(f.city,true));let p=el('p',{className:'goldSub'},a);el('strong',{textContent:C[f.city].name},p);p.append(' +3 cubes · Rate '+f.rate+' · Deck reshuffled');dur=4500}
 else if(f.kind==='outbreak'&&f.chainTotal>1){let a=el('div',{className:'alert outbreak chain goldAlert'},b);el('div',{className:'chainTag',textContent:'Chain Reaction'},a);let h=el('h3',{className:'goldTitle'},a);el('img',{className:'ico',src:tokenImg('outbreak'),alt:''},h);h.append(f.chainTotal+' Outbreaks');
  let path=el('div',{className:'chainPath'},a);f.chain.forEach((k,n)=>{if(n)el('span',{className:'arr',textContent:'→'},path);el('span',{className:'step',textContent:C[k].name},path)});
  let p=el('p',{className:'goldSub'},a);p.append(DISEASES[f.color]+' · Outbreaks ');el('strong',{textContent:(f.count+f.chainTotal-1)+' / 8'},p);dur=3200;playSound('outbreak');for(let n=1;n<f.chainTotal;n++)setTimeout(()=>playSound('outbreak'),260*n)}
 else if(f.kind==='outbreak'){let a=el('div',{className:'alert outbreak goldAlert'},b),h=el('h3',{className:'goldTitle'},a);el('img',{className:'ico',src:tokenImg('outbreak'),alt:''},h);h.append('Outbreak · '+C[f.city].name);let p=el('p',{className:'goldSub'},a);p.append(DISEASES[f.color]+' · Outbreaks ');el('strong',{textContent:f.count+' / 8'},p);dur=2800;playSound('outbreak')}
 else if(f.kind==='overrun'){let a=el('div',{className:'alert overrun goldAlert'},b),h=el('h3',{className:'goldTitle'},a),ph=tokenImg('hospital-'+f.color);if(ph)el('img',{className:'ico',src:ph,alt:''},h);h.append('Hospital Overrun');let p=el('p',{className:'goldSub'},a);el('strong',{textContent:C[f.city].name},p);p.append(' · '+f.count+(f.count===1?' patient flees':' patients flee')+' · Outbreaks ');el('strong',{textContent:state.outbreaks+' / 8'},p);dur=3200;playSound('outbreak')}
 else if(f.kind==='patient'||f.noBox){b.remove();if(f.after)applyCubes(f.after,f);let w=()=>{if(flyTarget)fxTimer=setTimeout(w,80);else nextFx()};fxTimer=setTimeout(w,50);return}   // no alert: the patient just slides to its new city
 else if(f.kind==='end'){let a=el('div',{className:'alert'+(state.status==='won'?' win'+(+$('fxSpeed').value<0?' still':''):' lose')},b);if(state.status==='won'){el('h3',{textContent:'Victory'},a)}else{let h=el('h3',{className:'goldTitle'},a);h.appendChild(defeatIcon(40));h.append('Defeat')}el('p',{textContent:(t=>t.charAt(0).toUpperCase()+t.slice(1))(String(f.text||'').replace(/^(Victory|Defeat)\s*[—:-]\s*/,''))},a);
  let prev=(state.log||[]).filter(l=>/^(Prevention token protects|Purification in .* protects)/.test(l)).length;
  let st=el('div',{className:'endStats'},a);
  for(let [lbl,val] of [['Turns',state.turn],['Researched',state.research.length+'/4'],['Railroads',state.rails.length],['Prevented',prev],['Outbreaks',state.outbreaks+'/8']]){let cell=el('span',{className:'endStat'},st);el('b',{textContent:String(val)},cell);el('small',{textContent:lbl},cell)}
  dur=state.status==='won'?7500:6000;playSound(state.status==='won'?'win':'lose');if(state.status==='won')victoryShow(dur)}
 if(f.blocked)blockedNote(f,b);
 let sticky=f.kind==='end'||speed===0||(f.blocked&&speed<0),ms=dur*(speed>0?speed:1);
 let sk=el('div',{className:'fxSkip'},b);let btn=(!sticky||f.kind==='end')?null:el('button',{textContent:(()=>{let n=fxQueue.filter(x=>!(x.kind==='outbreak'&&x.chainTotal>1&&x.chainIndex>1)).length;return n?'Continue ('+n+' more)':'Continue'})()},sk);if(btn)btn.onclick=e=>{e.stopPropagation();nextFx()};
 if(!sticky){let bar=el('div',{className:'fxBar',title:'Closes automatically; click to continue now'},sk);el('i',{style:'animation-duration:'+ms+'ms'},bar);fxTimer=setTimeout(nextFx,ms)}
 if(bmOn&&f.kind==='outbreak'){let [ax,ay]=DECK_SLOTS.infDeck,[bx,by,bw2,bh2]=DECK_SLOTS.infDisc,cx=(ax+bx+bw2)/2,cy=Math.max(ay,by)+Math.max(DECK_SLOTS.infDeck[3],bh2)/2+18,lp=((cx-BOARD_FIT[0])/BOARD_FIT[2]*100).toFixed(4),tp=((cy-BOARD_FIT[1])/BOARD_FIT[3]*100).toFixed(4);b.style.cssText=`position:absolute;left:${lp}%;top:${tp}%;transform:translate(-50%,-50%)`;box.className='on clear'}else box.className='on';
 box.onclick=()=>nextFx();if(btn)setTimeout(()=>btn.focus({preventScroll:true}),0)}
// Space bar: show where every pawn is (this screen only)
// Tapping the compass rose on the board does the same as the space bar (for the iPad): the pawns pulse so you can find them.
const COMPASS=[1031,865,55];
document.addEventListener('click',e=>{if(!bmOn||fxCurrent||document.querySelector('dialog[open]')||!e.target.closest||!e.target.closest('#board'))return;let m=$('board').getScreenCTM();if(!m)return;let x=(e.clientX-m.e)/m.a,y=(e.clientY-m.f)/m.d;if(Math.hypot(x-COMPASS[0],y-COMPASS[1])<COMPASS[2]){state.players.forEach((_,i)=>pawnPing(i,i*55))}});
document.addEventListener('keydown',e=>{if(e.key!==' '||e.repeat||fxCurrent||!bmOn||document.querySelector('dialog[open]')||/INPUT|SELECT|TEXTAREA|BUTTON|A/.test(document.activeElement?.tagName||''))return;e.preventDefault();state.players.forEach((_,i)=>pawnPing(i,i*55))});
document.addEventListener('keydown',e=>{if(fxCurrent&&(e.key==='Enter'||e.key===' '||e.key==='Escape')&&!document.querySelector('dialog[open]')){e.preventDefault();nextFx()}});


/* ---------- cubes appear after their alert, flying in ---------- */
let cubeView=null,flyDelay=null,flyTarget=null;
function hoverLink(cid,on){let P=$('pieces'),old=P.querySelector('.hoverLink');if(old)old.remove();if(!on||!cid||!C[cid])return;let c=C[cid],CV=cubeView||state.cubes,col=c.color==='yellow'?'#1f5fe0':'#ffe566',m=MARK[cid]||[0,0],g=svg('g',{class:'hoverLink','pointer-events':'none'},P),yl=c.color==='yellow';P.insertBefore(g,P.firstChild);svg('circle',{cx:c.x+m[0],cy:c.y+m[1],r:12,fill:'none',stroke:yl?'#1f5fe0':'#ffd93a','stroke-width':3},g);   // same ring as the reachable-city markers, drawn under the pawns

}
document.addEventListener('pointerover',e=>{let t=e.target&&e.target.closest&&e.target.closest('[data-hcity]');if(t&&t.closest('#pieces'))hoverLink(t.getAttribute('data-hcity'),true);else if(!(e.target.closest&&e.target.closest('.hoverLink')))hoverLink(null,false)});
// A group of three same-colour cubes turns slowly in the plane of the map, like a record. It eases back to its resting shape while the active pawn is in that city (pawns that are not active don't stop it).
let spinReg=[],spinSt={},spinT=0;const SPIN_DEG_PER_SEC=30,SPIN_REST=120;
function spinTick(t){requestAnimationFrame(spinTick);let dt=Math.min(.1,(t-(spinT||t))/1000);spinT=t;if(!spinReg.length||!state||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 let pa=state.players&&state.players[state.active],busy=!!cubeView||!!fxCurrent||!!flyTarget;
 for(let e of spinReg){let st=spinSt[e.cid+e.k]||(spinSt[e.cid+e.k]={a:0,v:0}),still=busy||(pa&&(pa.city===e.cid||pa.city2===e.cid));
  if(still){st.v=0;let tg=Math.round(st.a/SPIN_REST)*SPIN_REST;st.a+=(tg-st.a)*Math.min(1,dt*7);if(Math.abs(tg-st.a)<.05)st.a=tg}
  else{st.v+=(SPIN_DEG_PER_SEC-st.v)*Math.min(1,dt*2.5);st.a+=st.v*dt}
  st.a%=360;let [cx,cy]=e.its.reduce((q,i)=>[q[0]+i[1]/3,q[1]+i[2]/3],[0,0]),a=st.a*Math.PI/180,co=Math.cos(a),si=Math.sin(a),moving=Math.abs(st.a%SPIN_REST)>.05&&Math.abs(st.a%SPIN_REST-SPIN_REST)>.05;
  let pos=e.its.map(([im,x,y])=>{let dx=x-cx,dy=y-cy;return [im,cx+dx*co-dy*si,cy+dx*si+dy*co]});
  for(let [im,x,y] of pos){im.setAttribute('x',(x-9.5).toFixed(2));im.setAttribute('y',(y-9.5).toFixed(2))}
  if(moving){[...pos].sort((p,q)=>p[2]-q[2]).forEach(q=>e.g.appendChild(q[0]));e.sorted=1}else if(e.sorted){e.its.forEach(i=>e.g.appendChild(i[0]));e.sorted=0}}}
requestAnimationFrame(spinTick);
// When a group of cubes has to move (a neighbour gained cubes, a pawn came or went), it slides to its new place instead of jumping.
let cubePosPrev={},cubePosNow={};
function cubeGlide(im,key,x,y,glowIm){let now=performance.now(),pv=cubePosPrev[key],cur=[0,0];
 if(pv){let p=Math.min(1,(now-pv.t0)/260),e=1-(1-p)*(1-p);cur=[pv.from[0]*(1-e),pv.from[1]*(1-e)]}
 let ox=pv?pv.x+cur[0]:x,oy=pv?pv.y+cur[1]:y,dx=ox-x,dy=oy-y,from=[0,0],t0=pv?pv.t0:now;
 let run=kfs=>{im.animate(kfs,{duration:260,easing:'ease-out'});if(glowIm)glowIm.animate(kfs,{duration:260,easing:'ease-out'})};
 let runRem=(kfs,dur)=>{im.animate(kfs,{duration:dur,easing:'ease-out'});if(glowIm)glowIm.animate(kfs,{duration:dur,easing:'ease-out'})};
 if(pv&&Math.abs(dx)+Math.abs(dy)>.4&&Math.abs(dx)+Math.abs(dy)<150&&!matchMedia('(prefers-reduced-motion: reduce)').matches){from=[dx,dy];t0=now;run([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0px,0px)'}])}
 else if(pv&&pv.from&&(now-pv.t0)<260&&Math.abs(pv.x-x)+Math.abs(pv.y-y)<.4){from=pv.from;runRem([{transform:`translate(${cur[0]}px,${cur[1]}px)`},{transform:'translate(0px,0px)'}],Math.max(1,260-(now-pv.t0)))}
 cubePosNow[key]={x,y,from,t0}}
function cubeSpot(cid,color,j,view){let n=view[cid][color]||0;if(n){let [gx,gy]=groupOrigin(cid,color,view),H=groupH(cid,color,view),[px,py]=cubePos(Math.min(n,4),j,H);return [gx+px+9.5,gy+py+9.5]}let c=C[cid];return [c.x+20,c.y-5]}
function settleCubes(){if(flyTarget)return;if(!fxCurrent&&!fxQueue.length&&cubeView){cubeView=null;paint();return true}}
function outbreakRings(cid){let g=$('flyers'),c=C[cid];if(!c)return;for(let n=0;n<4;n++){let r=svg('circle',{cx:c.x,cy:c.y,r:16,fill:'none',stroke:'#ff2a2a','stroke-width':5,class:'outRing','pointer-events':'none',style:'animation-delay:'+n*.2+'s'},g);setTimeout(()=>r.remove(),1700+n*200)}}
// Chain reaction: the cube that could not fit in a full city flies there from the outbreak that sent it, then is absorbed (it is not added to the count shown).
let drawFxTimers=[];
function drawFxClear(){drawFxTimers.forEach(clearTimeout);drawFxTimers=[];let o=document.getElementById('drawFx');if(o)o.remove()}
// spread the hand apart so each drawn card has an empty slot waiting for it (the other cards glide aside)
function openHandGaps(f){let hs=drawHide.get(f.seat);if(!hs||!hs.size)return;let held=f.cards.filter(k=>hs.has(k)&&C[k]);if(!held.length)return;let rects=new Map(),q=()=>document.querySelectorAll('.hand[data-seat="'+f.seat+'"] .handCards button[data-k]');for(let b of q())rects.set(b.dataset.k,b.getBoundingClientRect());
 drawGap.set(f.seat,new Set(held));render();
 for(let b of q()){let o=rects.get(b.dataset.k);if(!o)continue;let n=b.getBoundingClientRect(),dx=o.left-n.left,dy=o.top-n.top;if(Math.abs(dx)<.5&&Math.abs(dy)<.5)continue;b.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:480,easing:'cubic-bezier(.3,.1,.2,1)'})}}
function drawCardsFlight(f,speed){drawFxClear();f.flown=true;let m=$('board').getScreenCTM(),sc=m.a,P=(x,y)=>[m.a*x+m.e,m.d*y+m.f];
 let [dx,dy,dw,dh]=DECK_SLOTS.plDeck,[tx,ty,tw,th]=DECK_SLOTS.plDisc,dc=P(dx+dw/2,dy+dh/2),tc=P(tx+tw/2,ty+th/2),h=dh*sc,w=h*804/1150;
 let hd=document.querySelector('.hand[data-seat="'+f.seat+'"]'),hr=hd?hd.getBoundingClientRect():null;
 // where each new card will be slotted: briefly show it in the hand, measure, hide it again (same tick, nothing is painted)
 let slots={},hs=drawHide.get(f.seat);if(hs){let held=f.cards.filter(k=>hs.has(k));if(held.length){held.forEach(k=>hs.delete(k));render();let hd2=document.querySelector('.hand[data-seat="'+f.seat+'"]');for(let k of held){let bt=hd2&&hd2.querySelector('button[data-k="'+k+'"]');if(bt){let r=bt.getBoundingClientRect();let nx=bt.nextElementSibling,nr=nx?nx.getBoundingClientRect():null,vis=nr&&Math.abs(nr.left-r.left)<r.width/2&&nr.top>r.top+4&&nr.top<r.bottom?nr.top-r.top:r.height;slots[k]=[r.left+r.width/2,r.top+r.height/2,r.width,r.height,vis]}}held.forEach(k=>hs.add(k));render();hd=document.querySelector('.hand[data-seat="'+f.seat+'"]')||hd;hr=hd?hd.getBoundingClientRect():hr}}
 let L=el('div',{id:'drawFx'},document.body);L.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40';
 let fb=hr?[hr.left+hr.width/2,hr.top+Math.min(Math.max(hr.height-40,20),hr.height*.8),w,h]:[innerWidth-100,innerHeight/2,w,h];
 let hold=2000*Math.max(1,speed>0?speed:1),pop=260,fly=950,slideMs=700,stag=130,n=f.cards.length,flyers=[];
 f.cards.forEach((k,i)=>{let c=i===0?dc:tc,off=i<2?0:(i-1)*28,cx=c[0]+off,cy=c[1]-40,d=el('div',{},L),src=cardArt(k,false),ep=String(k).startsWith('epidemic');
  d.style.cssText=`position:absolute;left:${cx-w/2}px;top:${cy-h/2}px;width:${w}px;height:${h}px;border-radius:${10*sc}px;overflow:hidden;box-shadow:0 8px 22px #000a;background:#e9dcb8 ${src?`url(${src}) center/107% auto no-repeat`:''};transform-origin:50% 50%`;
  if(!src)el('div',{textContent:cardName(k),style:'padding:10px;font:700 14px Literata,Georgia,serif;color:#3a2a10;text-align:center'},d);
  let rot=i%2?4:-4;d.animate([{transform:'translateY(36px) scale(.7)',opacity:0},{transform:`rotate(${rot}deg) scale(1.12)`,opacity:1}],{duration:pop,easing:'ease-out',fill:'both'});
  let sl=slots[k]||fb;   // one continuous path: arc to the point where the old slide-in begins, then glide into the slot
  flyers.push([d,cx,cy,rot,ep,sl[0]-300,sl[1],sl[0],sl[1],sl[2]/w,sl[3]/h,0])});
 quietDraw()||playSound('draw');
 // reveal over the piles, then fade out while the hand opens a strip-sized gap per card; the real cards then use the original slide-in
 drawFxTimers.push(setTimeout(()=>{openHandGaps(f);flyers.forEach(([d])=>d.animate([{opacity:1},{opacity:0}],{duration:450,fill:'both',easing:'ease-in'}));
  },pop+hold));
 let total=pop+hold+520;drawFxTimers.push(setTimeout(()=>L.remove(),total+40));fxTimer=setTimeout(nextFx,total)}
const INF_EDGE=cityId=>{let [x,y,w,h]=DECK_SLOTS.infDisc,cx=x+w/2,cy=y+h/2,tx=C[cityId].x,ty=C[cityId].y,dx=tx-cx,dy=ty-cy,t=Math.min((w/2+3)/Math.max(Math.abs(dx),1e-6),(h/2+3)/Math.max(Math.abs(dy),1e-6));return [cx+dx*t,cy+dy*t]};
let infBadgeTimer=null,infPending=[];
const infAnim=(f,speed)=>(f.kind==='infection'||f.kind==='epidemic')&&speed>=0&&!!(f.blocked||f.preview||f.after)&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
function infLanded(city){let i=infPending.indexOf(city);if(i>=0){infPending.splice(i,1);paint()}}
function infBadgeOut(){clearTimeout(infBadgeTimer);let b=document.getElementById('infBadge');if(b)b.animate([{opacity:1},{opacity:0}],{duration:250,fill:'forwards'}).onfinish=()=>b.remove()}
function infBadge(f){let g=document.getElementById('infFx'),bf=$('boardFrame');if(!g||!bf||!(f.blocked||f.kind==='epidemic'))return;let oldB=document.getElementById('infBadge');if(oldB)oldB.remove();let [tx,ty,tw,th]=DECK_SLOTS.infDisc,cx=tx+tw/2,cy=ty+th/2+16,bl=f.blocked||[],epi=f.kind==='epidemic';
 let one=bl.every(x=>x.city===f.city),all=bl.reduce((a,x)=>a+x.n,0),sc=bf.clientWidth/BOARD_FIT[2],lp=((cx-BOARD_FIT[0])/BOARD_FIT[2]*100).toFixed(4),tp=((cy-BOARD_FIT[1])/BOARD_FIT[3]*100).toFixed(4);
 let bg=el('div',{id:'infBadge',style:`position:absolute;left:${lp}%;top:${tp}%;transform:translate(-50%,-50%) scale(${sc});transform-origin:center;pointer-events:none;z-index:25`},bf);
 let card=el('div',{className:'goldAlert',style:'min-width:280px;max-width:340px;width:max-content;padding:13px 20px'},bg);
 if(epi){let h=el('h3',{className:'goldTitle',style:'font-size:21px'},card);h.appendChild(epiIcon(28));h.append('Epidemic');
  let p=el('p',{className:'goldSub',style:'font-size:14px'},card);el('strong',{textContent:C[f.city].name},p);p.append(' +3 cubes · Rate '+f.rate);
  if(bl.length){let bx=el('div',{style:'margin-top:8px;padding-top:6px;border-top:1px solid rgba(156,123,64,.35)'},card);
   for(let x of bl){let r=el('p',{className:'goldSub',style:'margin:4px 0 0;font-size:14px'},bx);el('strong',{textContent:C[x.city].name+(x.n>1?' ×'+x.n:'')},r);r.append(x.by==='water'?' · Purification token':' · Prevention token')}}}
 else{let h=el('h3',{className:'goldTitle dark',style:'font-size:20px'},card);el('img',{className:'ico',src:tokenImg(bl.every(x=>x.by==='nurse'||x.by==='prevention')?'prevention':'purification'),alt:'',style:'width:28px;height:28px'},h);h.append(one?'Infection Prevented':all+' Cubes Prevented');
  for(let x of bl){let r=el('p',{className:'goldSub',style:'margin:6px 0 0;font-size:14px'},card);el('strong',{textContent:C[x.city].name+(x.n>1?' ×'+x.n:'')},r);r.append(x.by==='water'?' · Purification token':' · Prevention token')}}
 bg.animate([{opacity:0,transform:`translate(-50%,-50%) scale(${sc*.8})`},{opacity:1,transform:`translate(-50%,-50%) scale(${sc})`}],{duration:240,easing:'ease-out',fill:'both'});
 let chimes=bl.reduce((a,x)=>a+(x.by==='water'?(x.n||1):1),0);
 for(let k=0;k<chimes;k++){if(k===0)playSound('blocked');else railTimers.push(setTimeout(()=>playSound('blocked'),k*480))}}
function infFxEnd(fade){let g=document.getElementById('infFx'),b=document.getElementById('infBadge');if(!fade){g&&g.remove();b&&b.remove();return}if(b)infBadgeOut();if(!g)return;g.animate([{opacity:1},{opacity:0}],{duration:380,fill:'forwards'}).onfinish=()=>{g.remove();positionPawnPanel()}}
function infCardFlight(f){let old=document.getElementById('infFx');if(old)old.remove();let oldB=document.getElementById('infBadge');if(oldB)oldB.remove();let g=svg('svg',{id:'infFx',viewBox:$('board').getAttribute('viewBox'),preserveAspectRatio:'xMidYMid meet',style:'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4'},$('boardFrame'));let [dx,dy,dw,dh]=DECK_SLOTS.infDeck,[tx,ty,tw,th]=DECK_SLOTS.infDisc,sx=dx+dw/2,sy=dy+dh/2,ex=tx+tw/2,ey=ty+th/2,c=svg('g',{},g);
 let zi=svg('svg',{x:-tw/2,y:-th/2,width:tw,height:th,viewBox:`${tw*.035} ${th*.035} ${tw*.93} ${th*.93}`,preserveAspectRatio:'xMidYMid slice','clip-path':'inset(0 round 10px)'},c);svg('image',{href:cardArt(f.city,true),x:0,y:0,width:tw,height:th,preserveAspectRatio:'xMidYMid slice'},zi);
 svg('rect',{x:-tw/2,y:-th/2,width:tw,height:th,rx:10,fill:'none',stroke:'#3a2a10','stroke-width':2},c);
 c.style.transform=`translate(${ex}px,${ey}px)`;
 c.animate([{transform:`translate(${sx}px,${sy}px) rotate(-6deg) scale(1)`},{transform:`translate(${(sx+ex)/2-20}px,${Math.min(sy,ey)+40}px) rotate(-3deg) scale(1.18)`,offset:.5},{transform:`translate(${ex}px,${ey}px) rotate(0deg) scale(1)`}],{duration:750,easing:'ease-in-out'});setTimeout(()=>infLanded(f.city),740);playSound('draw')}
function phantomCube(fromId,toId,k,origin){let g=$('flyers'),a=C[fromId],b=C[toId];if(!a||!b)return;let img=asset('tokens/cube-'+k),node;
 if(img)node=svg('image',{href:img,x:-9.5,y:-9.5,width:19,height:19,class:k==='black'||k==='yellow'?'':'cube-'+k,'pointer-events':'none'},g);else node=svg('rect',{x:-8.5,y:-8.5,width:17,height:17,rx:2,fill:DISEASE[k],stroke:'#f6e8cd','stroke-width':1.5,'pointer-events':'none'},g);
 let ox=origin?origin[0]:a.x,oy=origin?origin[1]:a.y,tx=b.x,ty=b.y,cx=(ox+tx)/2,cy=Math.min(oy,ty)-Math.min(170,40+Math.hypot(tx-ox,ty-oy)*.3),P=[],cum=[0];
 for(let n=0;n<=60;n++){let u=n/60,q=(1-u)*(1-u),w=2*(1-u)*u,e=u*u;P.push([q*ox+w*cx+e*tx,q*oy+w*cy+e*ty]);if(n)cum.push(cum[n-1]+Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]))}
 let frames=[],N=28;for(let q=0;q<=N;q++){let fr=q/N,d=fr*cum[60],m=1;while(m<60&&cum[m]<d)m++;let w=cum[m]>cum[m-1]?(d-cum[m-1])/(cum[m]-cum[m-1]):0,x=P[m-1][0]+(P[m][0]-P[m-1][0])*w,y=P[m-1][1]+(P[m][1]-P[m-1][1])*w;frames.push({transform:`translate(${x}px,${y}px) scale(${1.4-.4*fr})`,opacity:q===N?0:Math.min(1,fr*12),offset:fr})}
 node.animate(frames,{duration:900,easing:'linear',fill:'both'});setTimeout(()=>node.remove(),950)}
function flushFly(){if(!flyTarget)return;clearTimeout(flyDelay);flyDelay=null;$('flyers').replaceChildren();cubeView=flyTarget;flyTarget=null;supDeparted={};drawSupply()}
function applyCubes(next,f,extraDelay=0){flushFly();let from=cubeView||state.cubes;let adds=[];
 for(let c of MAP.cities)for(let k of COLORS){let d=(next[c.id][k]||0)-(from[c.id][k]||0);for(let j=0;j<d;j++)adds.push([c.id,k,(from[c.id][k]||0)+j])}
 let speed=+$('fxSpeed').value;if(f&&f.kind==='outbreak'&&f.from&&!f.phantom&&speed>=0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){f.phantom=true;phantomCube(f.from,f.city,f.color);flyTarget=next;flyDelay=setTimeout(()=>{flyDelay=null;flyTarget=null;applyCubes(next,f)},950);return}   // the cube lands first; only then does this city's outbreak start
 if(f&&f.kind==='outbreak'&&adds.length&&speed>=0&&!f.ringed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){f.ringed=true;outbreakRings(f.city);flyTarget=next;flyDelay=setTimeout(()=>{flyDelay=null;flyTarget=null;applyCubes(next,f)},950);return}
 if(!f||!adds.length||speed<0||matchMedia('(prefers-reduced-motion: reduce)').matches){if(adds.length)playSound('cube');cubeView=next;supDeparted={};paint();drawSupply();settleCubes();if(!(f&&fxQueue[0]&&fxQueue[0].kind==='outbreak'&&!fxQueue[0].from&&fxQueue[0].city===f.city))infFxEnd(true);return}
 let g=$('flyers'),fromCard=(f.kind==='infection'||f.kind==='epidemic')&&!!document.getElementById('infFx'),
  pat=(f.kind==='patient'&&!!f.from)||(f.kind==='overrun'&&!!f.city),pc=f.kind==='patient'?f.from:f.city,
  dur=pat?900:f.kind==='outbreak'?1000:1250,step=Math.min(200,1000/adds.length);
 let origins=pat?adds.map((_,i)=>cubeSpot(pc,f.color,Math.max(0,(from[pc][f.color]||1)-1-i),from)):[];
 let src0=f.kind==='outbreak'?[C[f.city].x,C[f.city].y]:(fromCard||f.kind==='infection'||f.kind==='epidemic')?INF_EDGE(adds[0][0]):[760,520];

 // Apply removals before takeoff. Reserve the destination layout while hiding cubes still in flight.
 let hold=JSON.parse(JSON.stringify(next));
 for(let [cid,k,j] of adds)hold[cid][k]=Math.min(hold[cid][k],j);
 cubeView=hold;flyTarget=next;
 if(pat)supDeparted[f.color]=(supDeparted[f.color]||0)+adds.length;
 paint();drawSupply();

 let kOff={},pending=adds.length;
 adds.forEach(([cid,k,j],i)=>{
  let [tx,ty]=cubeSpot(cid,k,j,next),img=asset('tokens/cube-'+k),node;
  // Shading on black and yellow cubes returns when they are placed on the board.
  if(img)node=svg('image',{href:img,x:-9.5,y:-9.5,width:19,height:19,class:k==='black'||k==='yellow'?'':'cube-'+k},g);
  else node=svg('rect',{x:-8.5,y:-8.5,width:17,height:17,rx:2,fill:DISEASE[k],stroke:'#f6e8cd','stroke-width':1.5},g);
  let ko=kOff[k]||0;kOff[k]=ko+1;let co=pat||f.kind==='outbreak'?null:counterPt(k,ko),[ox,oy]=origins[i]||co||src0;
  // one smooth arc at constant speed (or following the railroad route for a migrating patient taking the train)
  let rp=f.kind==='patient'&&f.from&&!EDGES.has(edgeKey(f.from,cid))&&state.rails.length?railPath(f.from,cid):null;
  let P=[],cum=[0],durI=dur;
  if(rp&&rp.length>2){let wpts=[[ox,oy],...rp.slice(1,-1).map(x=>[C[x].x,C[x].y]),[tx,ty]];for(let u=0;u<wpts.length-1;u++)for(let t=0;t<20;t++)P.push([wpts[u][0]+(wpts[u+1][0]-wpts[u][0])*t/20,wpts[u][1]+(wpts[u+1][1]-wpts[u][1])*t/20]);P.push([tx,ty]);for(let n=1;n<P.length;n++)cum.push(cum[n-1]+Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]));durI=Math.max(dur,Math.min(2200,500+cum[cum.length-1]*1.9))}
  else{let cx=(ox+tx)/2,cy=pat?(oy+ty)/2:Math.min(oy,ty)-170;for(let n=0;n<=60;n++){let u=n/60,a=(1-u)*(1-u),b=2*(1-u)*u,c=u*u;P.push([a*ox+b*cx+c*tx,a*oy+b*cy+c*ty]);if(n)cum.push(cum[n-1]+Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]))}}
  let lastC=cum[cum.length-1]||1,s0=co?co[2]:pat?1:f.kind==='outbreak'?1.4:(fromCard||f.kind==='infection'||f.kind==='epidemic')?1.6:3,frames=[],pts=[],N=rp&&rp.length>2?40:28;for(let q=0;q<=N;q++){let fr=q/N,d=fr*lastC,m=1;while(m<P.length-1&&cum[m]<d)m++;let w=cum[m]>cum[m-1]?(d-cum[m-1])/(cum[m]-cum[m-1]):0,x=P[m-1][0]+(P[m][0]-P[m-1][0])*w,y=P[m-1][1]+(P[m][1]-P[m-1][1])*w;frames.push({transform:`translate(${x}px,${y}px) scale(${s0+(1-s0)*fr})`,opacity:Math.min(1,fr*12),offset:fr});pts.push([x,y,s0+(1-s0)*fr,Math.min(1,fr*12)])}
  let pt0=!!img,delay=i*step+(extraDelay||0),isPatientMove=f.kind==='patient'&&!!f.from,departed=false,depart=()=>{if(departed||!co)return;departed=true;supDeparted[k]=(supDeparted[k]||0)+1;drawSupply()},land=()=>{
   if(cubeView!==hold)return;
   if(!isPatientMove||!sndCtx||sndCtx.state!=='running')playSound('cube');
   cubeView[cid][k]=Math.max(cubeView[cid][k]||0,j+1);
   if(departed)supDeparted[k]=Math.max(0,(supDeparted[k]||0)-1);
   node.remove();
   if(--pending===0){cubeView=next;flyTarget=null;supDeparted={};infFxEnd(true)}
   if(!settleCubes())paint();
   drawSupply();
  };
  if(isPatientMove)playPatientSteps(durI,delay);
  if(!pt0){if(co)railTimers.push(setTimeout(depart,delay));let animation=node.animate(frames,{duration:durI,delay,easing:'linear',fill:'both'});animation.onfinish=land}
  else{   // the cube shows at its final spot first, and the heavier landing work (sound, repaint) waits two frames so it cannot stall the flight. The cube is moved by setting its own position every frame (not a CSS transform), so its last frame is exactly where the landed cube is drawn
   node.setAttribute('opacity',0);let start=performance.now()+delay,place=u=>{let q=Math.min(N-1e-9,u*N),a0=pts[Math.floor(q)],a1=pts[Math.floor(q)+1],w=q-Math.floor(q),X=a0[0]+(a1[0]-a0[0])*w,Y=a0[1]+(a1[1]-a0[1])*w,S=a0[2]+(a1[2]-a0[2])*w,O=a0[3]+(a1[3]-a0[3])*w;node.setAttribute('x',X-9.5*S);node.setAttribute('y',Y-9.5*S);node.setAttribute('width',19*S);node.setAttribute('height',19*S);node.setAttribute('opacity',O)},
   tick=now=>{if(!node.isConnected)return;let u=(now-start)/durI;if(u<0){requestAnimationFrame(tick);return}if(!departed)depart();if(u>=1){node.setAttribute('x',tx-9.5);node.setAttribute('y',ty-9.5);node.setAttribute('width',19);node.setAttribute('height',19);node.setAttribute('opacity',1);requestAnimationFrame(()=>requestAnimationFrame(land));return}place(u+.9*u*u*(1-u));requestAnimationFrame(tick)};   // eases to a stop over the last stretch, so the last frame drawn is right at the landing spot
   place(0);requestAnimationFrame(tick)}
 });
}
function resetFx(){if(infPending.length){infPending=[];paint()}clearTimeout(infBadgeTimer);infFxEnd(false);drawFxClear();drawHide.clear();drawGap.clear();noSlide.clear();slideIn.clear();afterFx=[];microHide.clear();fxDoneMicro.clear();stopPawnFlights();stopRailFlights();turnFlash=false;holdActive=null;clearTimeout(fxTimer);trackView=null;fxQueue=[];fxCurrent=null;if(flyDelay){clearTimeout(flyDelay);flyDelay=null}flyTarget=null;$('flyers').replaceChildren();cubeView=null;supDeparted={};try{if(state)drawSupply()}catch(e){}$('fx').replaceChildren();$('fx').className=''}

/* ---------- hands ---------- */
let supDeparted={};   // cubes that have left their counter and are still flying
function supplyShown(k){let n=state.supply[k];if(cubeView){for(let c of MAP.cities)n+=(state.cubes[c.id][k]||0)-(cubeView[c.id][k]||0)}return n-(supDeparted[k]||0)}   // a cube still waiting to fly (or landing) counts as still in the supply; the counter drops when it takes off
function counterPt(k,off){let im=document.querySelector('#cubeCounts img.cube[data-k="'+k+'"][data-i="'+(supplyShown(k)-1-(off||0))+'"]')||document.querySelector('#cubeSupply .t img.cube-'+k),m=$('board').getScreenCTM();if(!im||!m)return null;let r=im.getBoundingClientRect();if(r.width<4)return null;return [(r.left+r.width/2-m.e)/m.a,(r.top+r.height/2-m.f)/m.d,Math.max(.5,r.width/(19*m.a))]}
// how loosely the purification-token and rail columns are piled: spacing between tokens, sideways and up/down scatter, and tilt (degrees, total spread)
let PILE={water:{step:5.5,x:14,y:2.65,rot:55},rail:{step:4.5,x:16,y:2.35,rot:100},cube:{step:1.75,x:0,y:48,rot:55,pos:{red:[1208,236],blue:[1267,239],black:[1328,235],yellow:[1390,239]}}};
function drawSupply(){{let old=$('tokCounts');if(old)old.remove()}try{lastSupSig=supSig()}catch(e){}
if(bmOn){let cc=$('cubeCounts'),noAnim=+$('fxSpeed').value<0;let px=v=>`calc(${v}px*var(--bs,1))`,jit=sd=>{let h=(sd*374761393+jitSalt()*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return ((h>>>0)%10000)/10000-.5},
  put=(src,cls,k,i,x,y,w,h,ghost,rot)=>{let im=cc.querySelector('img.'+cls+'[data-k="'+k+'"][data-i="'+i+'"]');
  if(!im){im=el('img',{src:src||'',alt:k,className:'sl '+cls+(ghost?' gone':'')},cc);im.dataset.k=k;im.dataset.i=i}else{if(im.getAttribute('src')!==(src||''))im.src=src||'';im.className='sl '+cls+(ghost?' gone':'')}
  im.style.left=px(x);im.style.top=px(y);im.style.width=px(w);im.style.height=px(h);im.style.zIndex=i;im.style.transform=rot?'rotate('+rot+'deg)':'';im.style.transition=noAnim?'none':''};
 CORDER.forEach((k,r)=>{let n=supplyShown(k),src=asset('tokens/cube-'+k),PC=PILE.cube,[cx,cy]=PC.pos[k],cStep=Math.min(6,40.25/Math.max(1,n-1)),cJ=n<=6?.65:1;for(let i=0;i<24;i++)put(src,'cube',k,i,cx+i*cStep+jit(i*5+r*131+71)*PC.x,cy+jit(i*5+r*131+72)*PC.y*cJ,16,16,i>=n,jit(i*5+r*131+73)*PC.rot)});
 let nw=state.waterSupply+waterPend-waterRet,wsrc=tokenImg('purification'),PW=PILE.water,wStep=Math.min(11.5,48/Math.max(1,nw-1)),wJ=nw<=6?.65:1;for(let i=0;i<14;i++)put(wsrc,'water','water',i,1214.5+jit(i*3+11)*PW.x,290.5+i*wStep+jit(i*3+12)*PW.y*wJ,33,33,i>=nw,jit(i*3+13)*PW.rot);
 let nr=state.railSupply+railPend,rsrc=railSupplyImg(),PR=PILE.rail,rStep=Math.min(10,57.3/Math.max(1,nr-1)),rJ=nr<=6?.65:1;for(let i=0;i<20;i++)put(rsrc,'rail','rail',i,1273+jit(i*3+51)*PR.x,293+i*rStep+jit(i*3+52)*PR.y*rJ,34,22,i>=nr,jit(i*3+53)*PR.rot)}else $('cubeCounts')?.replaceChildren();
 for(let im of document.querySelectorAll('#resources img[data-tok]')){let src=tokenImg(im.dataset.tok);if(src&&im.getAttribute('src')!==src)im.src=src;im.hidden=!src}
 let cs=$('cubeSupply');cs.replaceChildren();el('span',{className:'lbl',textContent:'Cubes left'},cs);for(let k of CORDER){let t=el('span',{className:'t',title:'Cubes left, '+k+': '+state.supply[k]},cs);let src=asset('tokens/cube-'+k);if(src)el('img',{src,alt:k+' cube',className:'cube-'+k},t);else el('i',{style:'display:inline-block;width:12px;height:12px;border-radius:2px;background:'+DISEASE[k]},t);t.append(String(supplyShown(k)))}
 let rs=$('researchStatus');rs.replaceChildren();el('span',{className:'lbl',textContent:'Researched'},rs);for(let k of CORDER){let done=state.research.includes(k),src=asset('tokens/research-'+k),t=el('span',{className:'t',title:DISEASES[k]+(done?' researched':' not researched yet')},rs);if(src)el('img',{src,alt:DISEASES[k],className:done?'':'off'},t);else{t.textContent=DISEASES[k];if(!done)t.style.opacity=.4}}}
// hand display order: the color you hold most of first, then the next, Events last; oldest city first within a color
function handOrder(hand){let cnt={};for(let k of hand)if(C[k])cnt[C[k].color]=(cnt[C[k].color]||0)+1;let rank=k=>C[k]?[0,CORDER.indexOf(C[k].color),FOUNDED[k]??0,0]:[1,0,0,0];return hand.slice().sort((a,b)=>{let x=rank(a),y=rank(b);for(let i=0;i<4;i++)if(x[i]!==y[i])return x[i]-y[i];return String(a)<String(b)?-1:1})}

// what is happening right now, shown at the top of the active player's box (never repeats the role name)
let lastStatus=null,discardMemo=null;   // discardMemo: how many cards the player had to discard when they went over the hand limit
function statusInfo(){
 if(state.status!=='playing'||state.phase==='setup'||state.phase==='ended')return null;
 let f=fxCurrent,k=f&&f.kind;
 if(k==='playerDraw')return {c:'b',t:'Drawing cards',d:(f.cards||[]).length+' cards'};
 if(k==='patient')return {c:'p',t:'Patients moving',d:'To hospitals'};
 if(k==='epidemic')return {c:'e',t:'Epidemic!',d:'Rate rises'};
 if(k==='infection'||k==='outbreak'||k==='overrun'||k==='cubeIn'){let n=state.infectionDrawn,tot=state.infectionDrawn+state.infectionRemaining;return {c:'r',t:'Infecting',d:n+' of '+tot,n,tot}}
 if(holdActive!=null)return lastStatus;
 {let fh=state.status==='playing'&&!['epidemic','setup','ended'].includes(state.phase)?fullNow():[];
  if(fh.length){let who=fh.includes(state.active)?state.active:fh[0],q=state.players[who],over=q.hand.length-(drawHide.get(who)?drawHide.get(who).size:0)-handLimit(q);
   if(!discardMemo||discardMemo.who!==who||over>discardMemo.need)discardMemo={who,need:over};let tot=discardMemo.need,n=tot-over;
   return {c:'e',t:who===state.active?'Discarding':plabel(who)+' discarding',d:n+' of '+tot,n,tot}}
  discardMemo=null}
 if(state.phase==='actions'&&state.actions===0&&!holdActive){let q=state.players[state.active],tt=q.role==='time_traveler',np=q.role==='nurse'&&state.prevention===null;if(np)return {c:'g',t:'Prevention token',d:'Choose region'};return tt||state.noRedraw?{c:'r',t:'Infecting',d:'Next'}:{c:'b',t:'Drawing cards',d:'2 cards'}}   // actions used up: next is the draw (Undo brings 'Actions' back)
 if(state.phase==='actions'){let tot=Math.max(state.actionsTotal||4,state.actions);return {c:'g',t:'Actions',d:(tot-state.actions)+' of '+tot,n:tot-state.actions,tot}}
 if(state.phase==='infection'){let n=state.infectionDrawn,tot=n+state.infectionRemaining;return {c:'r',t:'Infecting',d:n+' of '+tot,n,tot}}
 if(state.phase==='epidemic')return {c:'e',t:'Epidemic!',d:'Rate rises'};
 return null}
function updateStatus(){let b=document.getElementById('phaseStatus');if(!b)return;let s=statusInfo();if(s)lastStatus=s;b.replaceChildren();b.hidden=!s;if(!s){b.className='';return}b.className='phaseStatus '+s.c;el('div',{className:'t',textContent:s.t},b);let d=el('div',{className:'s'},b);if(s.tot){let pp=el('span',{className:'pips'},d);for(let q=0;q<s.tot;q++)el('i',{className:q<s.n?'':'off'},pp)}d.append(s.d)}

// Hand limit as the player sees it: cards still flying in from the deck do not count until they have landed
const overLim=(p,i)=>p.hand.length-(drawHide.get(i)?drawHide.get(i).size:0)>handLimit(p);
function fullNow(){return state.players.map((p,i)=>overLim(p,i)?i:-1).filter(i=>i>=0)}
let prevFull=null;
let goneKeys=new Set(),goneNext=new Set();
function drawHands(){goneNext=new Set();let box=$('hands'),top=$('activeHand'),n=state.players.length;box.replaceChildren();top.replaceChildren();
 state.players.forEach((p,i)=>{let act=shownActive()===i&&state.phase!=='setup',h=el('div',{className:'hand'+(act?' active':state.phase!=='setup'&&state.status==='playing'?' idle':'')+(overLim(p,i)?' over':'')},act?top:box);h.dataset.seat=i;let t=el('div',{className:'handTitle'},h);pawnIcon(p.role,t,act?17:14);el('span',{className:'roleLink',onmouseenter:()=>showPreview('role:'+p.role),onmouseleave:()=>hidePreview(),onclick:e=>{e.stopPropagation();showPreview('role:'+p.role,true)},textContent:bmOn&&p.city?roleName(p.role)+seatTag(i):roleName(p.role)+' · '+(p.city?C[p.city].name+(p.city2?' – '+C[p.city2].name:''):'choose start')+' · '+p.hand.length+'/'+handLimit(p)+seatTag(i),title:ROLE_TEXT[p.role]+(bmOn&&p.city?' · '+C[p.city].name+' · '+p.hand.length+'/'+handLimit(p)+' cards':'')},t);
  if(bmOn&&shownActive()===i)el('div',{id:'phaseStatus'},h);
  let cards=el('div',{className:'handCards'},h);let lastT=null;for(let k of handOrder(p.hand)){let t0=drawClose.get(k);t0=t0&&performance.now()-t0<1000?t0:null;let ph=false;if(drawHide.get(i)?.has(k)){if(!drawGap.get(i)?.has(k))continue;ph=true}let b=el('button',{className:(slideIn.has(k)&&bmOn&&performance.now()-slideIn.get(k)<900?'slideIn ':'')+'card '+(C[k]?.color||'event')+(selectedCards.includes(k)&&i===state.active?' selected':''),textContent:cardName(k),title:C[k]?cardName(k)+' — '+DISEASES[C[k].color]+' · founded '+fmtYear(FOUNDED[k]):EVENTS[k]+': '+EVENT_TEXT[k]},cards);b.dataset.k=k;if(lastT!=null&&bmOn&&i===state.active){b.classList.add('gapClosing');b.style.animationDelay=(180-(performance.now()-lastT))+'ms'}lastT=t0;if(ph){b.style.visibility='hidden';b.classList.add('gapSlot');b.tabIndex=-1}if(!bmOn||(shownActive()===i&&state.phase!=='setup')){b.onmouseenter=()=>showPreview(k);b.onmouseleave=()=>hidePreview()}if(i===state.active&&pickSet.size){if(pickSet.has(k))b.classList.add('pick');else{if(bmOn){b.classList.add('gone');if(!goneKeys.has(k))b.classList.add('goneNew');goneNext.add(k);cards.dataset.gone=(+cards.dataset.gone||0)+1}else b.classList.add('dim')}};if(i===state.active&&bmOn&&goneKeys.has(k)&&!b.classList.contains('gone'))b.classList.add('comeBack');if(i===state.active&&bmOn){if(!cards.dataset.vis)b.classList.add('stk0');if(!b.classList.contains('gone'))cards.dataset.vis=1}if(i!==state.active&&pickOther.get(i)?.has(k))b.classList.add('pick');if(b.classList.contains('slideIn'))b.style.animationDelay=-(performance.now()-slideIn.get(k))+'ms';let art=bmOn?cardArt(k,false):null;if(art){b.classList.add('thumb');b.style.backgroundImage='url('+art+')';b.textContent='';if(!(shownActive()===i&&state.phase!=='setup')){let sm=smallArt(art,160,u=>{if(b.isConnected)b.style.backgroundImage='url('+u+')'});if(sm)b.style.backgroundImage='url('+sm+')';b.onmouseenter=()=>showPreview(k);b.onmouseleave=()=>hidePreview()}}
   if(overLim(p,i)&&!['epidemic','setup','ended'].includes(state.phase)&&!EVENTS[k]){if(art){b.textContent='✕';b.classList.add('disc')}else b.textContent='✕ '+cardName(k);b.title='Discard to reach the hand limit';b.onclick=()=>{if(!mine(i)){if(bmOn)showPreview(k,true);return}perform({type:'discard',seat:i,card:k})};if(!bmOn)b.disabled=!mine(i)}
   else if(EVENTS[k]){let over=overLim(p,i)&&!['epidemic','setup','ended'].includes(state.phase);b.onclick=over?async()=>{if(!mine(i)){if(bmOn)showPreview(k,true);return}let a=await choose(EVENTS[k]+': play it now, or discard it to get down to the hand limit?',['play','discard'],['Play '+EVENTS[k],'Discard it'],false,k);if(a==='play')openEvent(i,k);else if(a==='discard')perform({type:'discard',seat:i,card:k})}:e=>{e.stopPropagation();showPreview(k,true,mine(i)&&!['setup','ended'].includes(state.phase)?()=>openEvent(i,k):null)};if(over)b.title=EVENTS[k]+': click to play or discard it';b.disabled=['setup','ended'].includes(state.phase)||(!bmOn&&!mine(i))}
   else b.onclick=e=>{if(bmOn){e.stopPropagation();if(i!==state.active&&pickOther.get(i)?.has(k)){sel.other=i;sel.direction='take';sel.dirChosen=true;goNow()}else if(i===state.active&&pickSet.has(k)){if(mode==='share'){sel.direction='give';sel.dirChosen=true}if(mode==='research')sel.rTouched=true;if(mode==='research'&&C[k].color!==sel.color){sel.color=C[k].color;selectedCards=[k]}else selectedCards=mode==='research'?(selectedCards.includes(k)?selectedCards.filter(c=>c!==k):[...selectedCards,k]):[k];render();if(mode!=='research')goNow()}else if(i===state.active&&mode==='purify'&&(legal.purify||[]).some(o=>o.card===k)){let rs=[...new Set(legal.purify.filter(o=>o.card===k).map(o=>o.region))];sel.region=rs.includes(sel.region)?sel.region:rs[0];selectedCards=[k];render();if(rs.length===1)goNow();else notice('This card works for '+rs.length+' regions. Click the region on the map, then confirm.')}else showPreview(k,true);return}if(i!==state.active||!['purify','ship','research'].includes(mode))return;if(mode==='research'){if(C[k].color!==sel.color)return;selectedCards=selectedCards.includes(k)?selectedCards.filter(c=>c!==k):[...selectedCards,k]}else selectedCards=[k];render()}}
  if(p.event){let art=bmOn?cardArt(p.event,false):null,b=el('button',{className:'card event'+(art?' thumb':''),textContent:art?'':'On role card: '+EVENTS[p.event],title:EVENTS[p.event]+': '+EVENT_TEXT[p.event]+' (kept on the University Professor card; it does not count toward the hand limit. Played from there, then removed from the game)'},cards);if(art){b.style.backgroundImage='url('+art+')';if(!(shownActive()===i&&state.phase!=='setup')){let sm=smallArt(art,160,u=>{if(b.isConnected)b.style.backgroundImage='url('+u+')'});if(sm)b.style.backgroundImage='url('+sm+')'}}b.onmouseenter=()=>showPreview(p.event);b.onmouseleave=()=>hidePreview();b.onclick=e=>{e.stopPropagation();showPreview(p.event,true,mine(i)&&!['setup','ended'].includes(state.phase)?()=>openEvent(i,p.event,true):null)};b.disabled=['setup','ended'].includes(state.phase)||!mine(i)}
  if(p.hold&&bmOn){let h2=p.hold,row=el('div',{className:'holdRow',title:'On the Student card'},h);if(h2.rail)el('img',{src:tokenImg('railroad'),className:'wide'},row);if(h2.water)el('img',{src:tokenImg('purification')},row);for(let c of h2.cubes){let src=asset('tokens/cube-'+c);if(src)el('img',{src,alt:c+' cube'},row)}}
  else if(p.hold){let h2=p.hold,bits=[];if(h2.rail)bits.push('railroad');if(h2.water)bits.push('purification');for(let c of h2.cubes)bits.push(c+' cube');el('div',{className:'detail',textContent:'On the Student card: '+(bits.join(', ')||'nothing yet')},h)}
  if(p.role==='time_traveler'&&state.revealed&&state.revealed.length){let r=el('div',{className:'detail ttBox'},h);el('div',{textContent:'Infection cards this turn:'},r);let row=el('div',{className:'ttCards thumbs'},r);state.revealed.forEach((k,j)=>{let nth=j===0?'1st':j===1?'2nd':j===2?'3rd':(j+1)+'th',tip='Will be infected '+nth+': '+C[k].name;let f=cardFace(k,true);f.title=tip;f.onmouseenter=()=>showPreview(k,false,null,true);f.onmouseleave=()=>hidePreview();row.appendChild(f)})}
  if(overLim(p,i)&&!['epidemic','setup','ended'].includes(state.phase))el(bmOn?'div':'span',{className:'detail overNote',textContent:bmOn?'Over the limit: click a card to discard it, or click an Event to play or discard it.':' Over the limit: click ✕ to discard, or click an Event to play or discard it.'},bmOn?h:cards);if(shownActive()===i&&holdActive==null&&state.phase!=='setup'&&state.status==='playing'){let ts=state.phase==='actions'?'Actions left: '+state.actions:state.phase==='draw'?'Draw cards':state.phase==='infection'?'Infection step':state.phase==='epidemic'?'Epidemic':state.phase==='discard'?'Discard to the limit':'';if(ts)el('div',{className:'turnState',textContent:ts},h)}});$('turnBox').hidden=state.phase==='setup'||inLobby();{let q=state.players[shownActive()];if(q)$('turnBox').style.setProperty('--pc',PAWN[q.role]||'#1f5a3a')}for(let [k,t] of slideIn)if(performance.now()-t>=900)slideIn.delete(k);goneKeys=goneNext}

/* ---------- action panel ---------- */
// suggested starting city: the one in hand with the most disease cubes (first in hand on a tie)
const autoPicked=new Set();
function bestStart(opts){let best=opts[0][0],bn=-1;for(let [k] of opts){let n=COLORS.reduce((t,c)=>t+((state.cubes[k]||{})[c]||0),0);if(n>bn){bn=n;best=k}}return best}
function drawSetup(){let box=$('startFields');box.replaceChildren();let online=Net.active,host=!online||Net.isHost,step=0;
 state.players.forEach((p,i)=>{let items=p.hand.filter(k=>C[k]);let opts=(items.length?items:Object.keys(C)).map(k=>[k,C[k].name]);
  if(!mine(i)){el('p',{className:'detail',textContent:plabel(i)+': '+(p.city?'starts in '+C[p.city].name:'is choosing a starting city…')},box);return}
  step++;
  if(online&&!p.city&&!inLobby()){let key=state.seed+':'+i;if(!autoPicked.has(key)){autoPicked.add(key);let c=bestStart(opts),tries=0,go=async()=>{if(state.phase!=='setup'||state.players[i].city||++tries>4)return;if(await perform({type:'pick',seat:i,city:c}))setTimeout(go,1200)};setTimeout(go,0)}}   // online: preselect too; retried only if a pick went through but was lost, and a cancelled question is left alone
  let cur=p.city||(online?'':sel['start'+i]);if(cur&&!opts.some(([v])=>v===cur))cur=online?'':bestStart(opts);if(!online&&!cur)cur=bestStart(opts);sel['start'+i]=cur;
  field(step+'. '+plabel(i)+': pick a starting city'+'','start'+i,opts,cur,async v=>{sel['start'+i]=v;if(await perform({type:'pick',seat:i,city:v}))pawnPing(i)},box,{blank:online&&!p.city})});
 let fp=$('firstPlayer'),lab=fp.parentElement,done=state.players.every(q=>q.city);lab.hidden=!host;$('begin').hidden=!host;if($('firstLabel'))$('firstLabel').textContent=(step+1)+'. Who goes first?';$('begin').textContent=(step+2)+'. Begin game';$('begin').disabled=online&&!done;
 if(!host){$('firstHint').textContent=done?'Everyone has chosen. Waiting for the host to begin the game.':'Choose your starting city from a City card in your hand. The host begins the game when everyone has chosen.';return}
 let sug=suggestFirst(),key=state.seed+':'+state.players.map(q=>q.hand.join()).join('|');fp.replaceChildren();state.players.forEach((p,i)=>{let k=oldestCard(p);el('option',{value:i,textContent:plabel(i)+(k?' · '+C[k].name+' '+fmtYear(FOUNDED[k]):'')},fp)});if(fp.dataset.key!==key){fp.dataset.key=key;fp.value=sug?String(sug.i):'0'}else if(+fp.dataset.v<state.players.length)fp.value=fp.dataset.v;fp.onchange=()=>fp.dataset.v=fp.value;fp.dataset.v=fp.value;buttonize(fp);
 let ties=sug?state.players.filter(q=>{let k=oldestCard(q);return k&&FOUNDED[k]===sug.y}).length:0;
 $('firstHint').textContent=(online&&!done?'Waiting for every player to choose a starting city. ':'')+(sug?'Oldest city in hand goes first (rulebook): '+C[sug.k].name+', founded '+fmtYear(sug.y)+(ties>1?'. Tied with another player, so choose between them.':'.')+' You can still change the first player.':'No City cards in hand, so choose the first player.')}
const ICON={carriage:'icons/carriage',train:'icons/train',ship:'icons/ship',build:'tokens/railroad',treat:'tokens/cube-red',hospital:'tokens/hospital-red',purify:'tokens/purification',agronomist:'tokens/purification',research:'tokens/research-blue',share:'icons/share',pgive:'icons/share',pswap:'icons/share',peek:'icons/look',attract:'tokens/cube-red',htreat:'tokens/hospital-red',ttswap:'icons/look',profdraw:'icons/drawcard',stbuild:'tokens/railroad',stwater:'tokens/purification',sttreat:'tokens/cube-red'};
// Moving, railroads and water are done by pointing at the map, so they get no ring buttons.
const MAP_ACTIONS=new Set(['carriage','train','ship','build','purify','treat']);
const ROLE_ACTION=new Set(['agronomist','pgive','pswap','peek','attract','htreat','ttswap','profdraw','stbuild','stwater','sttreat']);
// In the board layout the action buttons are small picture buttons; the words show as a tooltip.
function iconize(b,t){if(!bmOn)return b;let pa=state.players[state.active],hc=(t==='hospital'||t==='htreat')?C[pa.city]?.color:null,rc=t==='research'?(legal.research||[])[0]?.color:null,ac=null;if(t==='attract'&&pa.city){let tot={};for(let n of ADJ[pa.city])for(let k of COLORS)tot[k]=(tot[k]||0)+(state.cubes[n][k]||0);ac=COLORS.slice().sort((x,y)=>(tot[y]||0)-(tot[x]||0))[0];if(!tot[ac])ac=null}let img=asset(hc?'tokens/hospital-'+hc:rc?'tokens/research-'+rc:ac?'tokens/cube-'+ac:ICON[t]);if(!img)return b;b.textContent='';b.classList.add('iconBtn');b.dataset.tip=LABEL[t];b.title=LABEL[t];b.setAttribute('aria-label',LABEL[t]);el('img',{src:img,alt:'',className:'ico'},b);if(ROLE_ACTION.has(t)){let pa=roleAsset('pawns/pawn-',state.players[state.active].role);if(pa)el('img',{src:pa,alt:'',className:'badge'},b)}return b}
// Touch screens have no hover: the first tap on a hoverable target shows its ghost, a second tap on the same target confirms.
let armed=null,armList=[];
const TOUCHY=()=>window.__touch!==undefined?window.__touch:matchMedia('(hover: none)').matches;
function tapGate(key,show,hide){if(!TOUCHY())return false;if(armed&&armed.key===key){armed=null;return false}if(armed)armed.hide();armed={key,hide};show();return true}
function armAll(){let list=armList;armList=[];for(let it of list){let node=it.node||it.g.lastElementChild;if(!node)continue;let orig=node.onclick;node.setAttribute('data-arm',it.key);node.onclick=function(e){if(tapGate(it.key,it.show,it.hide)){if(e)e.stopPropagation();return}return orig&&orig.call(this,e)}}}
document.addEventListener('click',e=>{if(armed&&!(e.target.closest&&e.target.closest('[data-arm]'))){armed.hide();armed=null}},true);
function ghostRail(g,a,b){armList.push({g,key:'r'+a+'|'+b,show:()=>g.classList.add('armed'),hide:()=>g.classList.remove('armed')});let [mx,my,ang]=railSpot(a,b);svg('image',{href:tokenImg('railroad'),x:mx-22,y:my-12.5,width:44,height:25,transform:`rotate(${ang} ${mx} ${my})`,class:'ghostRail'},g)}
function ghostPawn(c,dot){let n=pawnsAt(c.id)+1,ps=pawnSpot(c.id,n),x=c.x+ps.dx+((n-1)/2)*20,y=c.y-4+ps.dy,g=svg('g',{style:'opacity:0;pointer-events:none;transition:opacity .12s'},$('pieces'));drawPawn(g,x,y,state.players[state.active].role,0,false);dot.addEventListener('mouseenter',()=>{g.style.opacity=.55});dot.addEventListener('mouseleave',()=>{g.style.opacity=0});armList.push({node:dot,key:'c'+c.id,show:()=>{g.style.opacity=.55},hide:()=>{g.style.opacity=0}})}
function ghostWater(r,poly){let sp=regionSpots(r,(state.water[r.id]||0)+1),[x,y]=sp.w,im=svg('image',{href:tokenImg('purification'),x:x-20,y:y-20,width:40,height:40,style:'opacity:0;pointer-events:none;transition:opacity .12s'},$('pieces'));poly.addEventListener('mouseenter',()=>{im.style.opacity=.6});poly.addEventListener('mouseleave',()=>{im.style.opacity=0});armList.push({node:poly,key:'w'+r.id,show:()=>{im.style.opacity=.6},hide:()=>{im.style.opacity=0}});return [x,y]}
function ghostPrevention(r,poly){let sp=regionSpots(r,Math.min(state.water[r.id]||0,8),true),[x,y]=sp.p,im=svg('image',{href:tokenImg('prevention'),x:x-20,y:y-20,width:40,height:40,style:'opacity:0;pointer-events:none;transition:opacity .12s'},$('pieces'));poly.addEventListener('mouseenter',()=>{im.style.opacity=.65});poly.addEventListener('mouseleave',()=>{im.style.opacity=0});armList.push({node:poly,key:'p'+r.id,show:()=>{im.style.opacity=.65},hide:()=>{im.style.opacity=0}});return [x,y]}
let pickSet=new Set(),pickHint='',pickOther=new Map(),passSeats=new Set(),seatPick=new Set(),extraSet=new Set(),edge2=[];
function drawAction(){let box=$('actionButtons');box.replaceChildren();pickSet=new Set();pickHint='';pickOther=new Map();passSeats=new Set();seatPick=new Set();extraSet=new Set();edge2=[];{let u=$('undo'),h=history[history.length-1];u.hidden=Net.active&&!Net.isHost?!(state.status==='playing'&&state.phase==='actions'&&state.actions<(state.actionsTotal||4)&&mine(state.active)):!h||state.status!=='playing'||(Net.active&&!mine(state.active));if(h)u.title='Undo: '+h.label+' (Ctrl+Z)';else if(!u.hidden)u.title='Ask the host to undo your last action'}$('actionForm').replaceChildren();$('confirm').hidden=true;$('setupPanel').hidden=state.phase!=='setup'||inLobby();$('actionArea').hidden=state.phase==='setup';$('actionHeading').hidden=state.phase==='ended';{let ah=$('actionHeading'),q=state.players[shownActive()];ah.replaceChildren();if(q&&state.phase!=='setup'){ah.style.setProperty('--pc',PAWN[q.role]||'#4c6b5c');pawnIcon(q.role,el('span',{className:'tp'},ah),15);el('span',{className:'who',textContent:plabel(shownActive())+'’s turn'},ah);el('span',{className:'sub',textContent:state.phase==='actions'?'Actions left: '+state.actions+' of 4':state.phase==='draw'?'draw 2 Player cards':state.phase==='infection'?'infection step':state.phase==='discard'?'discard down to the hand limit':''},ah)}else ah.textContent='Available actions'}$('actionHint').textContent='';
 if(state.phase==='setup'){drawSetup();return}
 for(let t of TYPES)if(legal[t]?.length&&!(bmOn&&MAP_ACTIONS.has(t)))iconize(el('button',{className:'action'+(mode===t?' chosen':''),textContent:LABEL[t],onclick:async()=>{if(t==='peek'&&!await ask('Look at the top 3 Player cards for 1 action? You can’t back out once you’ve seen them.'))return;if(t==='ttswap'&&!await ask('Look at the next 2 Infection cards for 1 action? You must then swap one of them with a visible card.'))return;ringOpen=false;mode=t;selectedCards=[];sel.to2='';sel.extra='';delete sel.passenger;sel.to2Chosen=sel.extraChosen=sel.otherChosen=sel.dirChosen=false;sel.rTouched=false;render();if(legal[t]?.length===1||t==='hospital')autoGo()}},box),t);
 if(state.status!=='playing'){$('actionHint').textContent=state.status==='won'?'Victory — all four diseases researched.':'Defeat — '+state.status.replace('lost: ','');return}
 if(fullNow().length&&state.phase!=='epidemic'){$('actionHint').textContent='Hand limit: discard from the highlighted hand above (✕), or play an Event.';return}
 if(state.phase!=='actions'){$('actionHint').textContent=state.phase==='epidemic'?'Another Epidemic is waiting. Events may be played before it resolves.':'Infection step. Events may be played between Infection cards.';return}
 if(!TYPES.some(t=>legal[t]?.length)){$('actionHint').textContent=nurseNeedsPlace()?'Choose an adjacent region on the map for your prevention token.':state.actions?'No legal actions. End actions to draw.':'No actions left. End actions to draw 2 cards.';return}
 if(!mode){$('actionHint').textContent='Choose an action, or click a ringed city on the map to move there. Only actions you can take right now are shown.';return}
 let options=legal[mode],p=state.players[state.active],form=$('actionForm');
 if(['carriage','train','ship','build','stbuild'].includes(mode)){let ids=byCubes(uniq(options.map(c=>c.to)));if(!ids.includes(sel.to)){sel.to=ids[0];sel.to2=''}field('Destination — or click a highlighted city','target',ids.map(k=>[k,C[k].name+cubeNote(k)]),sel.to,v=>{sel.to=v;sel.to2='';render()},form,{go:true,mapOnly:true});if(bmOn&&!pickHint)pickHint=mode==='ship'&&p.role!=='sailor'?'Click a highlighted port on the map, then the City card to discard.':'Click a highlighted city on the map.';
  let carrier=mode==='ship'&&p.role==='sailor'||mode==='train'&&p.role==='railwayman';let mates=others().filter(i=>state.players[i].city===p.city);
  if(carrier&&mates.length&&bmOn){if(sel.passenger===undefined)sel.passenger=false;mates.forEach(i=>passSeats.add(i));pickHint=(pickHint?pickHint+' ':'')+'To take a passenger, click their pawn first (click again to leave them).'}else if(carrier&&mates.length){let items=[['','No passenger'],...mates.map(i=>[String(i),'Take '+plabel(i)])];field('Passenger','passenger',items,sel.passenger===false?'':sel.passenger,v=>sel.passenger=v===''?false:v,form,{go:true})}else sel.passenger=false;
  if(mode==='build'&&p.role==='railwayman'&&!state.doubleRailUsed&&state.railSupply>=2){let next=ADJ[sel.to].filter(n=>n!==p.city&&possible({type:'build',to:sel.to,to2:n}));if(next.length&&bmOn){edge2=next;pickHint=(pickHint?pickHint+' ':'')+'Click a line to add a second token, or press the button to build just one.'}else if(next.length){field('Railwayman: second token (once per turn)','to2',[['','No second token'],...next.map(k=>[k,C[sel.to].name+' → '+C[k].name])],sel.to2,v=>{sel.to2=v;sel.to2Chosen=true;paint()},form,{go:true})}}}
 if(['treat','research','sttreat'].includes(mode)){let ids=uniq(options.map(c=>c.color));if(!ids.includes(sel.color))sel.color=ids[0];if(mode==='research'&&!selectedCards.length&&!sel.rTouched)selectedCards=handOrder(p.hand).filter(k=>C[k]&&C[k].color===sel.color).slice(0,5);field('Disease','disease',ids.map(k=>[k,DISEASES[k]]),sel.color,v=>{sel.color=v;selectedCards=[];sel.extra='';render()},form,{go:true,mapOnly:true});if(bmOn&&mode==='treat'&&!pickHint)pickHint=p.role==='rural_doctor'?'Click a cube in your city to treat it.':'Click a cube in your city to remove it.'}
 if(mode==='treat'&&p.role==='rural_doctor'){let near=uniq([p.city,...C[p.city].region_ids.flatMap(r=>R[r].adjacent_cities)]);let after=CP(state.cubes);after[p.city][sel.color]--;let items=[['','No extra cube']];for(let c of near)for(let k of COLORS)if(after[c][k]>0)items.push([c+'|'+k,C[c].name+' · '+k+' cube'+(after[c][k]>1?'s':'')+' ('+after[c][k]+')']);if(bmOn){for(let c of near)for(let k of COLORS)if(after[c][k]>0)extraSet.add(c);pickHint='Optional: click a nearby city with cubes to remove one more, or press Treat.';let best=null,bs=null;for(let c of near){let tot=COLORS.reduce((n,k)=>n+after[c][k],0);if(!tot)continue;let kk=COLORS.slice().sort((x,y)=>after[c][y]-after[c][x]||(x===sel.color?-1:y===sel.color?1:0))[0],sc=[tot,after[c][kk],c===p.city?1:0];if(!bs||sc[0]>bs[0]||(sc[0]===bs[0]&&(sc[1]>bs[1]||(sc[1]===bs[1]&&sc[2]>bs[2])))){best=c+'|'+kk;bs=sc}}
  if(best){let [bc,bk]=best.split('|');let bb=el('button',{type:'button',className:'action',onclick:()=>{sel.extra=best;sel.extraChosen=true;autoGo()}},form);let ci=asset('tokens/cube-'+bk);if(ci)el('img',{src:ci,alt:'',style:'height:20px;vertical-align:middle;margin-right:6px'},bb);bb.append('Also treat most infected: '+C[bc].name+(bc===p.city?' (here)':''))}}else field('Rural Doctor: extra cube','extra',items,sel.extra,v=>{sel.extra=v;sel.extraChosen=true},form,{go:true})}
 if(['purify','agronomist','stwater'].includes(mode)){let ids=uniq(options.map(c=>c.region));if(!ids.includes(sel.region))sel.region=ids[0];field('Adjacent region — or click it on the map','region',ids.map(k=>[k,k+' · water '+state.water[k]]),sel.region,v=>{sel.region=v;selectedCards=[];render()},form,{go:true,mapOnly:true});if(!bmOn)el('p',{className:'detail',textContent:R[sel.region].adjacent_cities.map(k=>C[k].name).join(' · ')},form);else if(mode!=='purify'||!pickSet.size)pickHint='Click a highlighted region on the map.'}
 if(mode==='share'||mode==='pgive'){let ids=uniq(options.map(c=>c.other));if(!ids.includes(+sel.other))sel.other=ids[0];field('Other player','other',ids.map(i=>[String(i),plabel(i)]),sel.other,v=>{sel.other=+v;sel.otherChosen=mode==='pgive';render()},form,{go:true,mapOnly:true});if(bmOn)ids.forEach(i=>seatPick.add(i));if(mode==='share'){let dirs=options.filter(c=>c.other===+sel.other).map(c=>c.direction);if(!dirs.includes(sel.direction))sel.direction=dirs[0];field('Transfer','direction',dirs.map(k=>[k,k==='give'?'Give the '+C[p.city].name+' card':'Take the '+C[p.city].name+' card']),sel.direction,v=>{sel.direction=v;sel.dirChosen=true},form,{go:true,mapOnly:true});if(bmOn){if(dirs.includes('give'))pickSet.add(p.city);if(dirs.includes('take'))pickOther.set(+sel.other,new Set([p.city]));pickHint=(ids.length>1?'Click the other player\'s pawn, then ':'Click ')+'the '+C[p.city].name+' card: yours to give it, theirs to take it.'}}else if(bmOn)pickHint='Click the player\'s pawn (or their hand) to give them the '+C[p.city].name+' card.';else el('p',{className:'detail',textContent:'Gives the '+C[p.city].name+' card to that player, wherever they are.'},form)}
 if(mode==='pswap'){let takes=uniq(options.map(c=>c.take));{let risk=col=>{let n3=0,n2=0,tot=0;for(let c of MAP.cities){let n=state.cubes[c.id][col]||0;if(n>=3)n3++;else if(n===2)n2++;tot+=n}return [n3,n2,tot]},rk={};for(let col of COLORS)rk[col]=risk(col);let cmp=(x,y)=>{for(let i=0;i<3;i++)if(rk[y][i]!==rk[x][i])return rk[y][i]-rk[x][i];return 0};takes=takes.map((k,i)=>[k,i]).sort((x,y)=>cmp(C[x[0]].color,C[y[0]].color)||x[1]-y[1]).map(x=>x[0])}if(!takes.includes(sel.swapTake))sel.swapTake=takes[0];if(bmOn){let tray=el('div',{className:'pileTray'},form);el('div',{className:'label',textContent:'Discard pile'},tray);for(let k of takes){let art=cardArt(k,false),b=el('button',{type:'button',className:'card thumb '+C[k].color+(sel.swapTake===k?' selected':''),title:C[k].name,onclick:()=>{sel.swapTake=k;selectedCards=[];render()}},tray);if(art){b.style.backgroundImage='url('+art+')';let sm=smallArt(art,160,u=>{if(b.isConnected)b.style.backgroundImage='url('+u+')'});if(sm)b.style.backgroundImage='url('+sm+')'}else b.textContent=C[k].name;b.onmouseenter=()=>showPreview(k,false);b.onmouseleave=()=>hidePreview()}}else field('Take from discard pile','swapTake',takes.map(k=>[k,C[k].name+' ('+DISEASES[C[k].color]+')']),sel.swapTake,v=>{sel.swapTake=v;selectedCards=[];render()},form,{go:true});let gives=options.filter(c=>c.take===sel.swapTake).map(c=>c.card);selectedCards=selectedCards.filter(k=>gives.includes(k));if(!selectedCards.length)selectedCards=[gives[0]];if(bmOn){pickSet=new Set(gives);pickHint='Click the City card to put in the discard pile.'}else{let pk=el('div',{className:'cardPicker'},form);el('div',{className:'label',textContent:'Card to put in the discard pile'},pk);for(let k of gives)el('button',{className:'miniCard '+C[k].color+(selectedCards.includes(k)?' selected':''),textContent:C[k].name,onclick:()=>{selectedCards=[k];render();goNow()}},pk)}}
 if(mode==='peek'){let top=state.playerDeck.slice(0,3);if(!sel.peek||sel.peek.join()!==[...sel.peek].sort().join()&&false||sel.peek.slice().sort().join()!==top.slice().sort().join())sel.peek=top.slice();el('p',{className:'detail',textContent:'Top of the Player deck (first = drawn next). Reorder, then confirm.'},form);let list=el('div',{className:bmOn?'peekList peekThumbs':'peekList'},form);if(bmOn)sel.peek.forEach((k,i)=>{let w=el('div',{className:'peekOne'},list),art=cardArt(k,false),b=el('div',{className:'card thumb '+(C[k]?.color||'event')},w);if(art){b.style.backgroundImage='url('+art+')';let sm=smallArt(art,160,u=>{if(b.isConnected)b.style.backgroundImage='url('+u+')'});if(sm)b.style.backgroundImage='url('+sm+')'}else b.textContent=cardName(k);b.onmouseenter=()=>showPreview(k,false);b.onmouseleave=()=>hidePreview();b.onclick=()=>showPreview(k,true);let r=el('div',{className:'peekBtns'},w);el('button',{textContent:'◀',disabled:i===0,onclick:()=>{[sel.peek[i-1],sel.peek[i]]=[sel.peek[i],sel.peek[i-1]];render()}},r);el('button',{textContent:'▶',disabled:i===sel.peek.length-1,onclick:()=>{[sel.peek[i+1],sel.peek[i]]=[sel.peek[i],sel.peek[i+1]];render()}},r)});else sel.peek.forEach((k,i)=>{let row=el('div',{},list);el('span',{className:'miniCard '+(C[k]?.color||(EVENTS[k]?'event':'epidemic')),textContent:(i+1)+'. '+cardName(k)},row);let up=el('button',{textContent:'↑',disabled:i===0,onclick:()=>{[sel.peek[i-1],sel.peek[i]]=[sel.peek[i],sel.peek[i-1]];render()}},row);let dn=el('button',{textContent:'↓',disabled:i===sel.peek.length-1,onclick:()=>{[sel.peek[i+1],sel.peek[i]]=[sel.peek[i],sel.peek[i+1]];render()}},row)})}
 if(['purify','research'].includes(mode)||(mode==='ship'&&p.role!=='sailor')){let eligible=p.hand.filter(k=>C[k]);if(mode==='purify')eligible=eligible.filter(k=>options.some(c=>c.card===k&&c.region===sel.region));if(mode==='ship')eligible=eligible.filter(k=>C[k].color===C[sel.to].color);if(mode==='research')eligible=bmOn?eligible.filter(k=>options.some(c=>c.color===C[k].color)):eligible.filter(k=>C[k].color===sel.color);selectedCards=selectedCards.filter(k=>eligible.includes(k)&&(mode!=='research'||!bmOn||C[k].color===sel.color));if(mode!=='research'&&!selectedCards.length)selectedCards=eligible.slice(0,1);if(mode==='research'&&!selectedCards.length&&eligible.length===5)selectedCards=eligible.slice();if(bmOn){pickSet=new Set(eligible);pickHint=mode==='research'?'Click five '+DISEASES[sel.color]+' City cards ('+selectedCards.length+'/5).':mode==='purify'?'Click a highlighted region on the map, then the City card to discard.':mode==='ship'&&eligible.length>1?'Choose which matching City card to discard for the ship to '+C[sel.to].name+': click one of the highlighted cards in your hand.':'Click the City card to discard.'}else{let pk=el('div',{className:'cardPicker'},form);el('div',{className:'label',textContent:mode==='research'?'Select five cards ('+selectedCards.length+'/5)':mode==='ship'?'Choose the City card to discard':'City card to discard'},pk);for(let k of eligible)el('button',{className:'miniCard '+C[k].color+(selectedCards.includes(k)?' selected':''),textContent:C[k].name,onclick:()=>{selectedCards=mode==='research'?(selectedCards.includes(k)?selectedCards.filter(c=>c!==k):[...selectedCards,k]):[k];render();if(mode!=='research')goNow()}},pk)}}
 if(mode==='hospital')$('actionHint').textContent='Discard '+C[p.city].name+' to place the '+DISEASES[C[p.city].color]+' hospital here'+(state.hospitals[C[p.city].color]?' (moves it from '+C[state.hospitals[C[p.city].color]].name+').':'.');
 if(mode==='treat'&&p.role!=='rural_doctor')$('actionHint').textContent='Remove one '+sel.color+' cube'+(p.city2?' from one of your two cities.':' from '+C[p.city].name+'.');
 if(mode==='stbuild')$('actionHint').textContent='Places the railroad token from your card. This costs no action.';if(mode==='stwater')$('actionHint').textContent='Places the purification token from your card. This costs no action.';if(mode==='sttreat')$('actionHint').textContent='Returns the cube on your card to remove a cube of that color here. This costs no action.';
 if(mode==='agronomist')$('actionHint').textContent='Place one purification token. No card required.';
 if(mode==='purify')$('actionHint').textContent='Places up to '+(p.role==='agronomist'?3:2)+' tokens ('+state.waterSupply+' left in supply).';
 if(pickHint)$('actionHint').textContent=pickHint+($('actionHint').textContent?' '+$('actionHint').textContent:'');
 $('confirm').hidden=false;$('confirm').textContent=mode==='peek'?'Confirm order · uses 1 action':LABEL[mode]+(FREEA.has(mode)?' · free':mode==='treat'&&sel.color==='red'&&hist(state,'red')&&state.players[state.active].city&&state.cubes[state.players[state.active].city].red>1?' · 2 actions (Typhus)':' · 1 action');$('confirm').disabled=mode==='research'&&selectedCards.length!==5;if(bmOn&&edge2.length)$('confirm').textContent='Build just one token · 1 action'}
async function makeCmd(){let p=state.players[state.active],cmd={type:mode};
 if(['carriage','train','ship','build','stbuild'].includes(mode))cmd.to=sel.to;
 if(mode==='ship'&&p.role!=='sailor')cmd.card=selectedCards[0];
 if(mode==='build'&&sel.to2)cmd.to2=sel.to2;
 if(['treat','research','sttreat'].includes(mode))cmd.color=sel.color;
 if(mode==='treat'&&sel.extra){let [city,color]=sel.extra.split('|');cmd.extra={city,color}}
 if(['purify','agronomist','stwater'].includes(mode))cmd.region=sel.region;if(mode==='purify')cmd.card=selectedCards[0];
 if(mode==='research')cmd.cards=selectedCards.slice();
 if(mode==='pswap'){cmd.card=selectedCards[0];cmd.take=sel.swapTake}
 if(mode==='peek')cmd.order=sel.peek.slice();
 if(mode==='share'||mode==='pgive'){cmd.other=+sel.other;if(mode==='share')cmd.direction=sel.direction;cmd.consent=await askSeat(cmd.other,plabel(cmd.other)+': do you agree to this card transfer?');if(!cmd.consent)return null}
 // Sailor by ship / Railwayman by train with someone else in the city: ask whether to take them along (unless already picked by clicking their pawn)
 {let p=state.players[state.active],carrier=mode==='ship'&&p.role==='sailor'||mode==='train'&&p.role==='railwayman',mates=others().filter(i=>state.players[i].city===p.city);
  if(carrier&&mates.length&&(sel.passenger==null||sel.passenger===false||sel.passenger==='')){let a=await choose((mode==='ship'?'Sailing':'Taking the train')+' to '+C[cmd.to].name+': take a passenger?',['none',...mates.map(String)],['Go alone',...mates.map(i=>'Take '+plabel(i))],false,null);if(a===null)return null;sel.passenger=a==='none'?false:a}}
 if(['ship','train'].includes(mode)&&sel.passenger!=null&&sel.passenger!==false&&sel.passenger!==''){cmd.passenger=+sel.passenger;cmd.consent=(!Net.active||mine(cmd.passenger))?true:await askSeat(cmd.passenger,plabel(cmd.passenger)+': do you agree to travel as a passenger?');if(!cmd.consent)return null}
 return cmd}

/* ---------- board ---------- */
function drawPawn(g,x,y,role,num,active,badge,seat){g=svg('g',{style:'pointer-events:none'},g);let col=PAWN[role]||'#888',dark=role==='scientist'?'#6b6250':'#1b1b1b';if(seat!=null)svg('ellipse',{cx:x,cy:y+1,rx:11,ry:3.8,fill:'#000',opacity:0,'data-pawn-shadow':seat},g);if(active)svg('ellipse',{cx:x,cy:y,rx:14,ry:5,fill:'none',stroke:'#ffe566','stroke-width':3},g);let b=seat!=null?svg('g',{'data-pawn-body':seat},g):g,img=roleAsset('pawns/pawn-',role);if(img){svg('image',{href:img,x:x-15,y:y-42,width:30,height:45},b)}else{svg('ellipse',{cx:x,cy:y,rx:10,ry:3.5,fill:col,stroke:dark,'stroke-width':1.3},b);svg('path',{d:`M${x-9} ${y} C${x-8} ${y-9} ${x-5} ${y-14} ${x-4} ${y-18} L${x+4} ${y-18} C${x+5} ${y-14} ${x+8} ${y-9} ${x+9} ${y} Z`,fill:col,stroke:dark,'stroke-width':1.3},b);svg('circle',{cx:x,cy:y-24,r:6.5,fill:col,stroke:dark,'stroke-width':1.3},b)}if(badge!=null){svg('circle',{cx:x,cy:y-17,r:9,fill:'#fffaf0',stroke:col==='#fff'||role==='scientist'?'#555':col,'stroke-width':2.2},b);let t=svg('text',{x:x,y:y-17,'text-anchor':'middle','dominant-baseline':'central',style:'stroke:none;fill:#1b1b1b;font:800 12px Literata,Georgia,serif;pointer-events:none'},b);t.textContent=String(badge)}}
function drawHospital(g,x,y,color,glowG){svg('ellipse',{cx:x,cy:y+1,rx:11,ry:3.8,fill:'#000',opacity:'0','data-hosp-shadow':color,'pointer-events':'none'},g);let body=svg('g',{'data-hosp-body':color,'pointer-events':'none'},g),img=asset('tokens/hospital-'+color);if(img){if(glowG&&(color==='black'||color==='yellow'))svg('image',{href:img,x:x-21,y:y-37,width:42,height:42,filter:color==='black'?'url(#cubeBlackGlowFx)':'url(#cubeYellowGlowFx)','data-hosp-glow':color,'pointer-events':'none'},glowG);svg('image',{href:img,x:x-21,y:y-37,width:42,height:42,'pointer-events':'none'},body);return}let c=HOSP[color];svg('path',{d:`M${x-12} ${y} V${y-13} L${x} ${y-24} L${x+12} ${y-13} V${y} Z`,fill:c,stroke:'#111','stroke-width':1.4},body);svg('path',{d:`M${x-14} ${y-12} L${x} ${y-25} L${x+14} ${y-12}`,fill:'none',stroke:'#111','stroke-width':2.2},body);svg('rect',{x:x-3,y:y-8,width:6,height:8,fill:'#f3e6c8',stroke:'#111','stroke-width':.8},body);svg('rect',{x:x-9.5,y:y-11,width:4,height:4,fill:'#f3e6c8'},body);svg('rect',{x:x+5.5,y:y-11,width:4,height:4,fill:'#f3e6c8'},body);svg('rect',{x:x-1,y:y-21,width:2,height:7,fill:'#fff'},body);svg('rect',{x:x-3.5,y:y-18.5,width:7,height:2,fill:'#fff'},body)}
function drawCityList(){let box=$('cityList');if(!box)return;box.replaceChildren();let view=cubeView||state.cubes;
 let rows=MAP.cities.map(c=>({c,n:COLORS.reduce((a,k)=>a+(view[c.id]?.[k]||0),0)})).filter(r=>r.n>0).sort((a,b)=>CORDER.indexOf(a.c.color)-CORDER.indexOf(b.c.color)||b.n-a.n||a.c.name.localeCompare(b.c.name));
 let h=el('div',{className:'clHead'},box);el('h2',{textContent:'Infected cities'},h);el('span',{className:'detail',textContent:rows.length?'Cities: '+rows.length+' · Cubes: '+rows.reduce((a,r)=>a+r.n,0):'No cubes on the board'},h);
 let grid=null,cur=null;
 for(let {c,n} of rows){if(c.color!==cur){cur=c.color;let g=rows.filter(r=>r.c.color===cur);let gh=el('div',{className:'clGroup '+cur},box);el('span',{textContent:DISEASES[cur]},gh);el('span',{className:'detail',textContent:'Cities: '+g.length+' · Cubes: '+g.reduce((a,r)=>a+r.n,0)},gh);grid=el('div',{className:'clGrid'},box)}let holders=state.players.map((q,i)=>[q,i]).filter(([q])=>q.hand.includes(c.id));
  let r=el('div',{className:'clRow '+c.color+(n>=3?' hot':''),title:c.name+': '+COLORS.filter(k=>view[c.id]?.[k]).map(k=>view[c.id][k]+' '+k+' cube'+(view[c.id][k]>1?'s':'')).join(', ')+(holders.length?' · card held by '+holders.map(([q,i])=>plabel(i)).join(', '):'')},grid);
  el('span',{className:'clName',textContent:c.name},r);let cu=el('span',{className:'clCubes'},r);
  for(let k of CORDER){let m=view[c.id]?.[k]||0;if(!m)continue;let src=asset('tokens/cube-'+k);for(let j=0;j<m;j++){if(src)el('img',{src,alt:k+' cube',className:'cube-'+k},cu);else el('i',{style:'background:'+DISEASE[k]},cu)}}
  let pw=el('span',{className:'clPawns'},r);for(let [q,i] of holders){let w=el('span',{className:'clPawn',title:plabel(i)+' holds this card'},pw);pawnIcon(q.role,w,13)}}}

// Card preview: hover a card in a hand (or a player's name) to see it full size; click a name to keep it open.
let prevEl=null,prevPinned=false;
document.addEventListener('click',e=>{if(prevPinned&&!e.target.closest('.card.thumb,.roleLink,.prevPlay')){hidePreview(true)}else if(prevPinned&&prevEl&&prevEl.contains(e.target))hidePreview(true)},true);
function hoverCity(cid){let old=$('cityHover');if(old)old.remove();let c=cid&&C[cid];if(!c||!$('board'))return;let mx=c.x+(MARK[cid]?MARK[cid][0]:0),my=c.y+(MARK[cid]?MARK[cid][1]:0),yl=c.color==='yellow',g=svg('g',{id:'cityHover',transform:`translate(${mx},${my})`,'pointer-events':'none'},$('board'));svg('circle',{cx:0,cy:0,r:14,fill:yl?'#3a7bff':'#ffd93a','fill-opacity':.32,stroke:yl?'#1f5fe0':'#ffe566','stroke-width':3},g);svg('circle',{cx:0,cy:0,r:14,class:'cityWave'+(yl?' blue':'')},g)}
function hidePreview(force){if(prevPinned&&!force)return;prevPinned=false;if(prevEl){prevEl.remove();prevEl=null}hoverCity(null)}
// The "Play" steps printed on the board (right side) open the three reminder cards (what each action does, and the turn order).
function showHelpCards(){if($('helpCards'))return closeHelpCards();let ov=el('div',{id:'helpCards',onclick:closeHelpCards},document.body);for(let k of ['actions-1','actions-2','actions-3']){let a=asset('instruction-cards/'+k);if(a)el('img',{src:a,className:k==='actions-3'?'portrait':'',alt:'Reminder card'},ov)}el('div',{className:'helpNote',textContent:'Click anywhere to close'},ov)}
function closeHelpCards(){$('helpCards')?.remove()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeHelpCards()});
$('shipHot').onclick=e=>{e.stopPropagation();showHelpCards()};
function showPreview(k,pin,onPlay,land){if(prevPinned&&!pin)return;prevPinned=false;if(prevEl){prevEl.remove();prevEl=null}hoverCity(C[k]?k:null);if(!cardArt(k,!!land))return;prevEl=el('div',{id:'cardPreview',className:land?'land':''},document.body);{let br=$('board').getBoundingClientRect(),uy=UISCALE?uiK:1;prevEl.style.cssText='left:auto;right:'+(document.documentElement.clientWidth-(br.left+br.width*(land?.957:.965)))+'px;top:'+(br.top+br.height*.614)+'px;transform:translateY('+(-50/uy).toFixed(3)+'%);transform-origin:100% 50%'}prevEl.appendChild(cardFace(k,!!land));if(pin){prevPinned=true;prevEl.classList.add('pinned');if(onPlay){let pb=el('button',{className:'prevPlay primary',textContent:'Play this Event',type:'button'},prevEl);pb.onclick=e=>{e.stopPropagation();hidePreview(true);onPlay()}}if(EVENTS[k])el('div',{className:'prevHint',textContent:'Click anywhere else to close'},prevEl)}}
document.addEventListener('click',()=>hidePreview(true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bmOn&&mode&&mode!=='peek'&&!document.querySelector('dialog[open]')){mode='';selectedCards=[];render()}
 if(e.key==='Escape'&&ringOpen){ringOpen=false;positionRing()}
 if(e.key==='Escape')hidePreview(true)});
// De-emphasis: a card loses saturation and contrast and takes on the colour of what it sits on (never see-through).
(function(){let S=.5,K=.55,lr=.2126,lg=.7152,lb=.0722,rows=[[lr,lg,lb],[lr,lg,lb],[lr,lg,lb]].map((r,i)=>r.map((w,j)=>K*((i===j?1:0)*S+w*(1-S))));
 let mk=(id,c)=>'<filter id="'+id+'" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="'+rows.map((r,i)=>r.map(v=>v.toFixed(4)).join(' ')+' 0 '+((1-K)*c[i]/255).toFixed(4)).join(' ')+' 0 0 0 1 0"/></filter>';
 document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+mk('dimPanel',[229,217,182])+mk('dimCity',[158,165,132])+mk('dimInf',[133,111,87])+'</defs></svg>')})();
// Deck pictures on the board: the Infection deck and discard (top), the Player deck and discard (bottom right).
const DECK_SLOTS={infDeck:[990,27,240,172],infDisc:[1256,24,250,173],plDeck:[1113,813,178,240],plDisc:[1325,813,174,240]};
// Which deck the current player should use next (it glows), and whether clicking a deck may advance the turn
const sliding=()=>{let t=performance.now();for(let v of slideIn.values())if(t-v<950)return true;return false};   // a drawn card still sliding into a hand
const boardBusy=()=>fxCurrent||fxQueue.length||busy||flyTarget||drawHide.size||sliding()||pawnFlying.size||railHide.size||waterHide.size||microHide.size||microFlying;
function deckReady(){if(boardBusy())markBusy(0);return !['setup','ended'].includes(state.phase)&&state.status==='playing'&&mine(state.active)&&holdActive==null&&!boardBusy()&&performance.now()>=actUntil+500&&!(fullNow().length&&state.phase!=='epidemic')&&!nurseNeedsPlace()}
function deckCue(){if(!deckReady())return null;let tt=state.players[state.active].role==='time_traveler';
 if(state.phase==='infection'||state.phase==='epidemic')return 'infDeck';if(state.phase==='actions'&&state.actions===0)return tt||state.noRedraw?'infDeck':'plDeck';return null}
function deckClick(slot){if(!deckReady())return;let ph=state.phase;{let np=$('nextPhase');if(np&&np.disabled)np.disabled=false}   // the button can be left switched off by an earlier repaint; clicking a switched-off button does nothing at all

 if(slot==='infDeck'&&(ph==='infection'||ph==='epidemic'||deckCue()==='infDeck'))$('nextPhase').click();
 else if(slot==='plDeck'&&ph==='actions'&&!state.noRedraw&&state.players[state.active].role!=='time_traveler')$('nextPhase').click()}
// Keep the glow in step with the game: animations finishing, hands settling and so on do not always repaint the board
let glowStart={},beatTurn=null,chimeTurn=null,prevCue=null;
// The chime / heartbeat for "draw a card" plays 10 seconds after the deck starts to sway, and only if the deck is still waiting on that same step.
let cueTimer=null;function scheduleCue(name,slot){clearTimeout(cueTimer);let snap=beatKey()+'|'+state.phase+'|'+state.infectionDrawn;cueTimer=setTimeout(()=>{if(deckCue()===slot&&beatKey()+'|'+state.phase+'|'+state.infectionDrawn===snap)playSound(name)},10000)}
const beatKey=()=>state.seed+'|'+state.turn+'|'+state.active;
function updateDeckGlow(){let cue=deckCue(),ok=deckReady();if(ok){let np=$('nextPhase');if(np&&np.disabled&&!holdActive&&!fxCurrent&&!fxQueue.length)np.disabled=false}
 // heartbeat: each time the Infection deck starts to glow for the next Infection card (once per card; not when a page is reopened mid-turn)
 if(cue==='infDeck'&&prevCue!=='infDeck'&&state.phase==='infection'){let k=beatKey()+'|'+state.infectionDrawn;if(beatTurn!==k){if(beatTurn!==null)scheduleCue('heartbeat','infDeck');beatTurn=k}}
 // small bell: when the Player deck starts to glow (actions used up), once per turn
 if(cue==='plDeck'&&prevCue!=='plDeck'){if(chimeTurn!==null)scheduleCue('chime','plDeck');chimeTurn=''}
 if(chimeTurn===null&&cue!=='plDeck')chimeTurn='';
 if(beatTurn===null&&state.phase!=='infection')beatTurn='';prevCue=cue;
 for(let g of document.querySelectorAll('#board .deckArt[data-slot]')){let s=g.dataset.slot,on=cue===s;g.classList.toggle('deckGlow',on);if(on){if(!glowStart[s])glowStart[s]=performance.now();g.style.animationDelay=-(((performance.now()-glowStart[s])/1000)%3)+'s'}else{delete glowStart[s];g.style.animationDelay=''}if(s==='infDeck'||s==='plDeck')g.style.cursor=ok?'pointer':'';let r=g.querySelector('.deckRing');
 if(r)r.remove()}}
setInterval(updateDeckGlow,150);
function drawDecks(T){let cue=deckCue();
 let put=(slot,href,n,label,dim)=>{let [x,y,w,h]=DECK_SLOTS[slot],isDisc=slot==='infDisc'||slot==='plDisc',emptyPl=slot==='plDeck'&&!n&&state.status==='playing';if(!isDisc&&!emptyPl&&(!href||!n))return;let g=svg('g',{class:'deckArt'+(cue===slot?' deckGlow':''),'data-slot':slot},T);
  if(slot==='infDeck'||slot==='plDeck'){g.style.cursor=deckReady()?'pointer':'';g.style.pointerEvents='all';g.addEventListener('click',()=>deckClick(slot))}
  else if(isDisc){g.style.cursor='pointer';g.style.pointerEvents='all';g.addEventListener('click',e=>{e.stopPropagation();if(!mapPick)showDiscardPile(slot)})}
  svg('title',{},g).textContent=isDisc?(label+': '+(n?n+' (click to view)':'empty')):label+': '+n;
  if(href&&n)svg('image',{href,x,y,width:w,height:h,preserveAspectRatio:'xMidYMid slice','clip-path':'inset(0 round 10px)',...(dim?{filter:'url(#'+dim+')'}:{})},g);
  else if(emptyPl)svg('rect',{x:x+1,y:y+1,width:w-2,height:h-2,rx:10,fill:'rgba(243,230,200,.14)',stroke:'rgba(107,90,58,.55)','stroke-width':2,'stroke-dasharray':'7 5'},g);
  else if(isDisc)svg('rect',{x,y,width:w,height:h,rx:10,fill:'transparent'},g);
  if(slot==='infDeck'||slot==='infDisc'||(!n&&!emptyPl))return;if(slot==='plDeck'&&n<=10)g.classList.add('lowDeck');let bw=14+9.5*String(n).length;svg('rect',{class:'badgeBg',x:x+w-bw-6,y:y+h-28,width:bw,height:22,rx:11,fill:'#f3e6c8',stroke:'#6b5a3a','stroke-width':1.1},g);let t=svg('text',{class:'badgeTx',x:x+w-6-bw/2,y:y+h-12,'text-anchor':'middle','font-size':15.5,'font-weight':700,'font-family':'Literata, Georgia, serif',fill:'#222',stroke:'none','stroke-width':0,style:'stroke:none;fill:#222;font:700 15.5px Literata,Georgia,serif'},g);t.textContent=n};
 let ib=asset('tokens/infection-back'),cb=asset('tokens/city-back');
 put('infDeck',ib,state.infectionDeck.length,'Infection deck');
 put('plDeck',cb,state.playerDeck.length,'Player deck');
 let dis=infPending.length?state.infectionDiscard.filter(k=>!infPending.includes(k)):state.infectionDiscard,ti=dis[dis.length-1],tp=state.discard[state.discard.length-1];
 put('infDisc',ti?cardArt(ti,true):null,dis.length,'Infection discard','dimInf');
 put('plDisc',tp?cardArt(tp,false):null,state.discard.length,'Player discard','dimCity');updateDeckGlow()}
function hashJ(t){let h=jitSalt();t=String(t);for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))%100003;return h}
let jitMemo=['',0];function jitSalt(){let q=String(state&&state.seed||'');if(jitMemo[0]!==q){let h=7;for(let i=0;i<q.length;i++)h=(h*31+q.charCodeAt(i))%100003;jitMemo=[q,h]}return jitMemo[1]}   // the cosmetic jitter differs from game to game (it follows the game's seed)
let lastSupSig='';function supSig(){return CORDER.map(supplyShown).join()+'|'+(state.waterSupply+waterPend)+'|'+(state.railSupply+railPend)}
function paint(){try{if(state&&bmOn&&supSig()!==lastSupSig)drawSupply()}catch(e){}armed=null;armList=[];drawCityList();for(let k of ['areas','tracks','pieces'])$(k).replaceChildren();let A=$('areas'),T=$('tracks'),P=$('pieces');drawDecks(T);if(!$('hg'))$('board').insertAdjacentHTML('afterbegin','<defs><radialGradient id="hg"><stop offset="0" stop-color="#ff1c1c" stop-opacity=".95"/><stop offset=".5" stop-color="#ff2a2a" stop-opacity=".5"/><stop offset="1" stop-color="#ff2a2a" stop-opacity="0"/></radialGradient><filter id="hb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>');
 let p=state.players[state.active];let occupied=new Set(state.players.flatMap(q=>[q.city,q.city2]).filter(Boolean));
 let quick=quickMoves(),regionMode=['purify','agronomist','stwater'].includes(mode)&&canAct(),regionPickActive=regionMode||(mapPick&&mapPick.kind==='region')||(nurseNeedsPlace()&&mine(state.active)&&!mapPick&&!mode&&!fxCurrent&&!fxQueue.length),targets=['carriage','train','ship','build'].includes(mode)&&canAct()?new Set((legal[mode]||[]).map(c=>c.to)):new Set();
 T.style.pointerEvents=regionPickActive?'none':'';P.style.pointerEvents=regionPickActive?'none':'';
 avoidShapes={cities:[],polys:[]};for(let id of targets)if(C[id])avoidShapes.cities.push([C[id].x,C[id].y]);for(let id of extraSet)if(C[id])avoidShapes.cities.push([C[id].x,C[id].y]);if(regionMode)for(let r of MAP.regions)if((legal[mode]||[]).some(c=>c.region===r.id))avoidShapes.polys.push(r.boundary_cities.filter(k=>C[k]).map(k=>[C[k].x,C[k].y]));if(mapPick&&!mapPick.ev)for(let o of mapPick.options){if(mapPick.kind==='region'){let rr=R[o];if(rr)avoidShapes.polys.push(rr.boundary_cities.filter(k=>C[k]).map(k=>[C[k].x,C[k].y]))}else if(C[o])avoidShapes.cities.push([C[o].x,C[o].y])}
 for(let r of MAP.regions){let active=regionMode&&r.id===sel.region,cand=regionMode&&(legal[mode]||[]).some(c=>c.region===r.id),hasW=(state.water[r.id]||0)+(waterKeep.get(r.id)||0)>0,hasP=state.prevention===r.id;if(!active&&!cand&&hasW)svg('polygon',{points:regionPoly(r),fill:'#3b8df2','fill-opacity':.11,stroke:'none'},A);if(!active&&!cand&&hasP)svg('polygon',{points:regionPoly(r),fill:'#e04040','fill-opacity':.1,stroke:'none'},A);if(active||cand||$('showRegions').checked){let poly=svg('polygon',{points:regionPoly(r),fill:active?'#ffd93a':'#d9a400','fill-opacity':active?.28:cand?(bmOn?.2:.1):.04,stroke:active?'#ffe566':cand&&bmOn?'#d9a400':'none','stroke-width':active?3:2,'stroke-linejoin':'round','stroke-dasharray':cand&&!active&&bmOn?'10 7':'none'},A);if(cand||active)poly.setAttribute('data-regpick',1);if(cand){poly.style.cursor='pointer';if(bmOn)ghostWater(r,poly);poly.addEventListener('mouseenter',()=>{poly.setAttribute('fill','#ffd93a');poly.setAttribute('fill-opacity',.35)});poly.addEventListener('mouseleave',()=>{poly.setAttribute('fill',active?'#ffd93a':'#d9a400');poly.setAttribute('fill-opacity',active?.28:bmOn?.2:.1)})}poly.onclick=()=>{if(cand){sel.region=r.id;selectedCards=[];render();autoGo()}}}if($('showRegions').checked){let t=svg('text',{x:r.label_position.x,y:r.label_position.y+30,'text-anchor':'middle',style:'font-size:11px'},P);t.textContent=r.id}}
 if(mapPick&&mapPick.kind==='region')for(let r of MAP.regions){if(!mapPick.options.has(r.id))continue;let selOn=mapPick.selected&&mapPick.selected.has(r.id),hv=mapPick.hover===r.id,poly=svg('polygon',{points:regionPoly(r),fill:'#ffd93a','fill-opacity':hv?.35:selOn?.5:.2,stroke:selOn?'#fff':'#ffe566','stroke-width':hv||selOn?5:3,'stroke-linejoin':'round',class:'pickable','data-regpick':1},A);poly.style.cursor='pointer';svg('title',{},poly).textContent=regionLabel(r.id);if(bmOn){if(mapPick.nurse)ghostPrevention(r,poly);else if(mapPick.waterGhost!==false)ghostWater(r,poly)}poly.onclick=e=>{e.stopPropagation();mapPick.pick(r.id)};poly.onmouseenter=()=>{mapPick.hover=r.id;if(!selOn)poly.setAttribute('fill-opacity',.35);for(let b of document.querySelectorAll('#choiceOptions button'))b.classList.toggle('hot',b.textContent===regionLabel(r.id))};poly.onmouseleave=()=>{if(mapPick.hover===r.id)mapPick.hover=null;poly.setAttribute('fill-opacity',selOn?.5:.2);for(let b of document.querySelectorAll('#choiceOptions button'))b.classList.remove('hot')}}
if(bmOn&&canAct()&&!mode&&!mapPick)for(let r of MAP.regions){let w=['purify','agronomist'].find(t=>(legal[t]||[]).some(c=>c.region===r.id));if(!w)continue;let poly=svg('polygon',{points:regionPoly(r),fill:'#ffd93a','fill-opacity':0,stroke:'none','data-regpick':1},A);poly.style.cursor='pointer';svg('title',{},poly).textContent='Click to place a purification token in '+regionLabel(r.id);ghostWater(r,poly);poly.addEventListener('mouseenter',()=>poly.setAttribute('fill-opacity',.35));poly.addEventListener('mouseleave',()=>poly.setAttribute('fill-opacity',0));poly.onclick=()=>{ringOpen=false;mode=w;sel.region=r.id;selectedCards=[];render();autoGo()}}
if(nurseNeedsPlace()&&mine(state.active)&&!mapPick&&!mode&&!fxCurrent&&!fxQueue.length){let p0=state.players[state.active];for(let rid of C[p0.city].region_ids){let r=R[rid];if(!r)continue;let poly=svg('polygon',{points:regionPoly(r),fill:'#ffd93a','fill-opacity':.2,stroke:'#ffe566','stroke-width':3,'stroke-linejoin':'round','data-regpick':1},A);poly.style.cursor='pointer';svg('title',{},poly).textContent='Click to place the Nurse\u2019s prevention token in '+regionLabel(r.id);ghostPrevention(r,poly);poly.addEventListener('mouseenter',()=>poly.setAttribute('fill-opacity',.35));poly.addEventListener('mouseleave',()=>poly.setAttribute('fill-opacity',.2));poly.onclick=e=>{e.stopPropagation();perform({type:'nurse',region:r.id})}}}
 // railroads
 {let rg=svg('g',{'pointer-events':'none'},T);if(RAIL_TRACK_MODE){for(let k of state.rails){if(railHide.has(k))continue;let geom=railEdgeGeom(k);if(geom)drawRailTrack(rg,geom)}}else{let railImg=railSupplyImg(),railFall=tokenImg('railroad');for(let k of state.rails){if(railHide.has(k))continue;let [a,b]=k.split('|'),[mx,my,ang]=railSpot(a,b),p=railPatch(k,mx,my,ang);if(p){svg('image',{href:p,x:mx-16.6,y:my-4.8,width:33.2,height:9.6,preserveAspectRatio:'none',transform:`rotate(${ang} ${mx} ${my})`},rg);svg('image',{href:railImg,x:mx-22,y:my-12.5,width:44,height:25,transform:`rotate(${ang} ${mx} ${my})`},rg)}else svg('image',{href:railFall,x:mx-22,y:my-12.5,width:44,height:25,transform:`rotate(${ang} ${mx} ${my})`},rg)}}}
if(mapPick&&mapPick.kind==='city'&&ceFrom&&C[ceFrom])for(let o of mapPick.options){if(!C[o])continue;let d=edgeD(ceFrom,o),g=svg('g',{class:'edgeBuild ceEdge'},T);svg('path',{d,fill:'none',stroke:'#ffd54a','stroke-width':9,'stroke-linecap':'round',class:'edgeGlow'},g);let hit=svg('path',{d,fill:'none',stroke:'transparent','stroke-width':36,'stroke-linecap':'round',style:'cursor:pointer;pointer-events:stroke'},g);svg('title',{},hit).textContent='Stand between '+C[ceFrom].name+' and '+C[o].name;hit.onclick=e=>{e.stopPropagation();mapPick.pick(o)}}
if(mapPick&&mapPick.kind==='edge')for(let key of mapPick.options){let [a,b]=key.split('|'),on=mapPick.selected&&mapPick.selected.has(key),d=edgeD(a,b),g=svg('g',{class:'edgeBuild '+(on?'edgeOn':'edgeCand')},T);svg('path',{d,fill:'none',stroke:'#ffd54a','stroke-width':7,'stroke-linecap':'round',class:'edgeGlow'},g);ghostRail(g,a,b);let hit=svg('path',{d,fill:'none',stroke:'transparent','stroke-width':36,'stroke-linecap':'round',style:'cursor:pointer;pointer-events:stroke'},g);svg('title',{},hit).textContent=C[a].name+' ↔ '+C[b].name;hit.onclick=e=>{e.stopPropagation();mapPick.pick(key)}}
if(bmOn&&canAct()&&(!mode||mode==='build')&&!mapPick&&legal.build?.length){let p0=state.players[state.active],seen=new Set();for(let c of legal.build){let a=p0.city2?p0.city:p0.city,b=c.to;if(!a||!b||a===b||seen.has(b))continue;seen.add(b);let d=edgeD(a,b),g=svg('g',{class:'edgeBuild'},T),glow=svg('path',{d,fill:'none',stroke:'#ffd54a','stroke-width':7,'stroke-linecap':'round',class:'edgeGlow'},g),gr=ghostRail(g,a,b),hit=svg('path',{d,fill:'none',stroke:'transparent','stroke-width':36,'stroke-linecap':'round',style:'cursor:pointer;pointer-events:stroke'},g);svg('title',{},hit).textContent='Click to build a railroad to '+C[b].name;hit.onclick=e=>{e.stopPropagation();ringOpen=false;selectedCards=[];let pp=state.players[state.active];if(pp.role==='railwayman'&&!state.doubleRailUsed&&state.railSupply>=2&&ADJ[b].some(n=>n!==pp.city&&possible({type:'build',to:b,to2:n}))){mode='build';sel.to=b;sel.to2='';sel.to2Chosen=false;render();return}mode='';perform({type:'build',to:b})}}}
 if(mode==='build'&&sel.to2&&canAct()&&ADJ[sel.to]&&ADJ[sel.to].includes(sel.to2)){let a=sel.to,b=sel.to2;svg('path',{d:edgeD(a,b),fill:'none',stroke:'#ffe566','stroke-width':4,'stroke-dasharray':'8 6'},T)}
 // water & prevention
 for(let r of MAP.regions){let wn=(state.water[r.id]||0)+(waterKeep.get(r.id)||0),hasW=wn,hasP=state.prevention===r.id;if(!hasW&&!hasP)continue;let sp=regionSpots(r,hasW?Math.min(wn,8):0),pc=sp.p;
  if(hasW){let n=Math.min(wn,8),st=8,[x,y]=sp.w;   // tokens stack with a small offset instead of showing a number
   for(let q=0;q<n;q++){let wim=svg('image',{href:tokenImg('purification'),x:x-20+(q-(n-1)/2)*st+((hashJ(r.id+q)%100)/100-.5)*2.4,y:y-20-(q-(n-1)/2)*st+((hashJ(q+r.id+'y')%100)/100-.5)*2.4,width:40,height:40,'pointer-events':'none'},P);if(q>=n-(waterHide.get(r.id)||0)){wim.setAttribute('opacity','0');wim.dataset.r=r.id+'#'+q}}}
  if(hasP)svg('image',{href:tokenImg('prevention'),x:pc[0]-20,y:pc[1]-20,width:40,height:40,'pointer-events':'none'},P)}
 // tracks
 let [rx,ry]=RATE_POS[shownRate()];$('outbreaks').textContent=shownOut()+'/8';$('rate').textContent=RATE[shownRate()];svg('image',{href:tokenImg('infection_rate'),x:rx-33.5,y:ry-33.5,width:67,height:67},P);
 let [ox,oy]=OUT_POS[Math.min(8,shownOut())];svg('image',{href:tokenImg('outbreak'),x:ox-39.5,y:oy-39.5,width:79,height:79},P);
 for(let c of state.research){if(microHide.has(c))continue;let [x,t,bt,dx=1.5,dy=1]=RESEARCH_POS[c],y=(t+bt)/2,h=bt-t,ul=asset('tokens/research-underlay-'+c);if(ul)svg('image',{href:ul,x:x-16,y:t+1,width:37,height:bt-t-2,preserveAspectRatio:'none','pointer-events':'none'},P);let img=asset('tokens/research-'+c);if(img){let H=h*1.03;svg('image',{href:img,x:x+dx-H/2,y:t+h/2-H/2+dy,width:H,height:H,filter:'url(#researchFx)',class:'researchMark'},P)}else{svg('circle',{cx:x,cy:y,r:17,fill:DISEASE[c],stroke:'#f6e8cd','stroke-width':3},P);let t=svg('text',{x,y:y+6,'text-anchor':'middle',style:'font-size:18px'},P);t.textContent='✓'}}
 for(let c of COLORS){if(!state.hospitals[c])continue;let [dx,dy]=DISEASE_POS[c],hit=svg('circle',{cx:dx,cy:dy,r:30,fill:'transparent',style:'cursor:pointer'},P);svg('title',{},hit).textContent=DISEASES[c]+' hospital in '+C[state.hospitals[c]].name+' — click to locate';hit.onclick=e=>{e.stopPropagation();hospitalPing(c)}}
 // cities: cubes, hospitals, targets
 let CV=cubeView||state.cubes;
 // while cubes are flying in, the group is laid out as it will finally be (so every cube lands exactly where it stays); only the cubes that have landed are drawn
 let LV=flyTarget&&!flyDelay?flyTarget:CV;
 let CG=svg('g',{id:'cubeGlows','pointer-events':'none'},P);
 cubePosPrev=cubePosNow;cubePosNow={}; spinReg=[];for(let c of MAP.cities){let present=layColors(c.id,LV),used=[];if(present.length){for(let k of present){let n=CV[c.id][k]||0,nL=LV[c.id][k]||0,img=asset('tokens/cube-'+k),[cx,oy]=groupOrigin(c.id,k,LV),CH=groupH(c.id,k,LV),GW=groupW(c.id,k,LV);used.push([cx,oy,cx+GW,oy+CH]);if(!n)continue;if(img){let SG=null,SI=[];let tr=!cubeView&&(c.id===p.city||c.id===p.city2)&&canAct()&&(legal.treat||[]).concat(mode==='sttreat'?legal.sttreat||[]:[]).some(x=>x.color===k);let gim=[],lvf=null,grow=on=>gim.forEach(([i,x,y,g])=>{if(on){let tf='translate('+x+' '+y+') scale(1.12) translate('+(-x)+' '+(-y)+')';i.setAttribute('transform',tf);if(g)g.setAttribute('transform',tf)}else{i.removeAttribute('transform');if(g)g.removeAttribute('transform')}});
 if(tr){let pts=CH>19&&GW<49?[[cx-2,oy+CH+2],[cx+GW+2,oy+CH+2],[cx+GW-8,oy-2],[cx+8,oy-2]]:[[cx-2,oy-2],[cx+GW+2,oy-2],[cx+GW+2,oy+CH+2],[cx-2,oy+CH+2]],hz=svg('polygon',{points:pts.map(a=>a.join(',')).join(' '),class:'cubeHit'},P);hz.onclick=e=>{e.stopPropagation();treatCube(k,c.id)};hz.onmouseenter=()=>grow(true);lvf=e=>{if(!(e.relatedTarget&&(e.relatedTarget===hz||gim.some(g=>g[0]===e.relatedTarget))))grow(false)};hz.onmouseleave=lvf;svg('title',{},hz).textContent='Click to treat '+DISEASES[k]+' here'}
 for(let j=0;j<n;j++){let [qx,qy]=cubePos(Math.min(nL,4),j,CH);let gw=(k==='black'||k==='yellow')?svg('image',{href:img,x:cx+qx,y:oy+qy,width:19,height:19,filter:k==='black'?'url(#cubeBlackGlowFx)':'url(#cubeYellowGlowFx)',class:'cube-glow-'+k,'data-hcity':c.id},CG):null;let im=svg('image',{href:img,x:cx+qx,y:oy+qy,width:19,height:19,class:'cube-'+k+(tr?' treatable':''),'data-hcity':c.id},SG||P);cubeGlide(im,c.id+'|'+k+'|'+j,cx+qx,oy+qy,gw);if(SG)SI.push([im,cx+qx+9.5,oy+qy+9.5]);if(tr){gim.push([im,cx+qx+9.5,oy+qy+9.5,gw]);im.onmouseenter=()=>grow(true);im.onmouseleave=lvf;im.onclick=e=>{e.stopPropagation();treatCube(k,c.id)};svg('title',{},im).textContent='Click to treat '+DISEASES[k]+' here'}}if(SG)spinReg.push({cid:c.id,k,g:SG,its:SI})}else{svg('rect',{x:cx,y:oy+CH-19+3,width:17,height:17,rx:2,fill:DISEASE[k],stroke:'#f6e8cd','stroke-width':1.5},P);let t=svg('text',{x:cx+8.5,y:oy+CH-19+16.5,'text-anchor':'middle',style:'font-size:12px'},P);t.textContent=n}}}
  let hospLater=null,hs=COLORS.filter(color=>state.hospitals[color]===c.id);if(hs.length){if(occupied.has(c.id))used.push(pawnSpot(c.id,pawnsAt(c.id)).r);let [hx,hy]=hospitalOrigin(c.id,hs.length,used);hospLater=()=>hs.forEach((color,i)=>drawHospital(P,hx+15+30*i,hy+28,color,CG))}
  let pk=mapPick&&mapPick.kind==='city'&&!ceFrom&&mapPick.options.has(c.id),qm=!pk&&!mapPick&&quick.has(c.id),tg=targets.has(c.id)||pk,mx=c.x+(MARK[c.id]?MARK[c.id][0]:0),my=c.y+(MARK[c.id]?MARK[c.id][1]:0),dot=svg('circle',{cx:mx,cy:my,r:15,fill:tg?'#ffd93a':'#fff','fill-opacity':tg?.25:qm?.08:0,stroke:tg?'#ffe566':qm?'#d9a400':'transparent','stroke-width':tg?3:2.5,'stroke-dasharray':'none','data-hcity':c.id},P);if(pk){dot.setAttribute('r',13);dot.setAttribute('fill',c.color==='yellow'?'#3a7bff':'#ffd93a');dot.setAttribute('fill-opacity',.28);dot.setAttribute('stroke',c.color==='yellow'?'#1f5fe0':'#ffe566');dot.setAttribute('stroke-width',2.8);let wg=svg('g',{transform:`translate(${mx},${my})`,'pointer-events':'none'},P);svg('circle',{cx:0,cy:0,r:13,class:'cityWave'+(c.color==='yellow'?' blue':'')},wg)}else if(tg||qm){dot.setAttribute('class','reachDot');dot.setAttribute('r',12);if(c.color==='yellow'){dot.style.stroke='#1f5fe0';dot.setAttribute('fill','#3a7bff')}}svg('title',{},dot).textContent=c.name+(c.port?' (port)':'')+(qm?' · click to '+quick.get(c.id).label:'');if(pk&&mapPick.selected&&mapPick.selected.has(c.id)){dot.setAttribute('stroke','#ffd54a');dot.setAttribute('stroke-width',5);dot.setAttribute('fill','#ffd54a');dot.setAttribute('fill-opacity',.45)}if(!pk&&bmOn&&canAct()&&(qm||(tg&&['carriage','train','ship'].includes(mode))))ghostPawn(c,dot);if(tg||qm){let fwd=(ev)=>dot.dispatchEvent(new MouseEvent(ev)),mk=(el)=>{el.setAttribute('fill','transparent');el.setAttribute('data-arm','hit');el.style.cursor='pointer';el.addEventListener('click',e=>{e.stopPropagation();if(dot.onclick)dot.onclick(e)});el.addEventListener('mouseenter',()=>fwd('mouseenter'));el.addEventListener('mouseleave',()=>fwd('mouseleave'));svg('title',{},el).textContent=c.name+(qm?' · click to '+quick.get(c.id).label:'')},lb=CITY_LABEL[c.id];mk(svg('circle',{cx:mx,cy:my,r:27},P));if(lb)mk(svg('rect',{x:lb[0]-lb[2]/2,y:lb[1]-lb[3]/2,width:lb[2],height:lb[3],rx:5},P))}if(pk){dot.style.cursor='pointer';dot.onclick=()=>mapPick.pick(c.id)}else if(tg){dot.style.cursor='pointer';dot.onclick=()=>{sel.to=c.id;sel.to2='';render();autoGo()}}else if(extraSet.has(c.id)){dot.style.cursor='pointer';dot.setAttribute('stroke','#ffd54a');dot.setAttribute('stroke-width',3);dot.setAttribute('fill','#ffd54a');dot.setAttribute('fill-opacity',.25);dot.onclick=async()=>{let ks=COLORS.filter(k=>(state.cubes[c.id][k]||0)-(c.id===p.city&&k===sel.color?1:0)>0);if(!ks.length)return;let k=ks.length===1?ks[0]:await choose('Which cube from '+c.name+'?',ks,ks.map(k=>k+' cube'));if(k==null)return;sel.extra=c.id+'|'+k;sel.extraChosen=true;render();autoGo()}}else if(qm){dot.style.cursor='pointer';dot.onclick=()=>quickMove(c.id)}if(hospLater)hospLater();if($('showNames').checked){let t=svg('text',{x:c.x+12,y:c.y-18,style:'font-size:12px'},P);t.textContent=c.name}}
 // pawns
 let byCity={};state.players.forEach((q,i)=>{if(q.city&&!q.city2)(byCity[q.city]=byCity[q.city]||[]).push(i)});state.players.forEach((q,i)=>{if(q.city&&q.city2&&!pawnFlying.has(i)){let [ex,ey]=edgePt(q.city,q.city2,.5);drawPawn(P,ex,ey+8,q.role,i+1,i===state.active&&state.phase!=='setup',null,i)}});for(let [cid,seats] of Object.entries(byCity)){let c=C[cid],n=seats.length,ps=pawnSpot(cid,n);seats.forEach((i,j)=>{if(pawnFlying.has(i))return;let x=c.x+ps.dx+(j-(n-1)/2)*20,y=c.y-4+ps.dy;drawPawn(P,x,y,state.players[i].role,i+1,i===state.active&&state.phase!=='setup',null,i)})}
 if(bmOn&&canAct()&&!mapPick){let ring2=(i,on)=>{let [qx,qy]=pawnPos(i,state);if(on)svg('ellipse',{cx:qx,cy:qy+2,rx:19,ry:8,fill:'none',stroke:'#ffd54a','stroke-width':3.5},P);let h=svg('circle',{cx:qx,cy:qy-16,r:16,fill:'transparent',style:'cursor:pointer'},P);return h};
  for(let i of passSeats){let h=ring2(i,String(sel.passenger)===String(i));svg('title',{},h).textContent='Click to take '+plabel(i)+' with you';h.onclick=e=>{e.stopPropagation();sel.passenger=String(sel.passenger)===String(i)?false:String(i);render()}}
  for(let i of seatPick){let h=ring2(i,mode==='share'&&+sel.other===i&&seatPick.size>1);svg('title',{},h).textContent=plabel(i);h.onclick=e=>{e.stopPropagation();sel.other=i;if(mode==='pgive'){sel.otherChosen=true;render();autoGo()}else render()}}
  for(let n of edge2){let d=edgeD(sel.to,n),g=svg('g',{class:'edgeBuild'},T);svg('path',{d,fill:'none',stroke:'#ffd54a','stroke-width':7,'stroke-linecap':'round',class:'edgeGlow',style:'opacity:.55'},g);ghostRail(g,sel.to,n);let hit=svg('path',{d,fill:'none',stroke:'transparent','stroke-width':36,'stroke-linecap':'round',style:'cursor:pointer;pointer-events:stroke'},g);svg('title',{},hit).textContent='Click to add a second token to '+C[n].name;hit.onclick=e=>{e.stopPropagation();sel.to2=n;sel.to2Chosen=true;render();autoGo()}}}
 if(ringAvail()||(bmOn&&canAct()&&!mapPick)){let [gx,gy]=pawnPos(state.active,state),hit=svg('circle',{cx:gx,cy:gy-16,r:17,fill:'transparent',style:'cursor:pointer'},P);hit.onclick=e=>{e.stopPropagation();toggleRing()};svg('title',{},hit).textContent='Click your pawn to show or hide your actions'}armAll()}

/* ---------- render ---------- */
// keep the side panel from overflowing: shrink a long button list (it scrolls) rather than push the page
function fitChoices(){let a=document.querySelector('aside');if(!a)return;let f=$('actionForm');f.style.maxHeight='';f.style.overflowY='';for(let g of document.querySelectorAll('#actionForm .choiceGroup.many,#startFields .choiceGroup.many')){g.style.maxHeight='';let over=a.scrollHeight-a.clientHeight;if(over>0)g.style.maxHeight=Math.max(60,g.clientHeight-over-2)+'px'}
 let over=a.scrollHeight-a.clientHeight;if(over>0&&f.clientHeight>80){f.style.maxHeight=Math.max(80,f.clientHeight-over-2)+'px';f.style.overflowY='auto'}}
let lastMode='',modeState=null;
function fitHands(){if(!bmOn)return;document.querySelectorAll('#hands .handCards').forEach(hc=>{let t=[...hc.querySelectorAll('button.card.thumb')];t.forEach(x=>x.style.marginLeft='');if(t.length<2)return;let w=t[0].offsetWidth||42,avail=hc.clientWidth-2,need=w+(t.length-1)*(w/2);if(need<=avail)return;let step=Math.max(6,(avail-w)/(t.length-1));t.forEach((x,i)=>{if(i)x.style.marginLeft=(step-w)+'px'})})}
window.addEventListener('resize',()=>requestAnimationFrame(fitHands));
const warmed=new Map();
// load and decode the pictures of the next cards in both decks ahead of time, so they are ready the moment a card is drawn
function warmNext(){try{if(typeof state==='undefined'||!state)return;let n=0;const warm=(k,land)=>{let u=cardArt(k,land);if(!u||warmed.has(u)||n>=24)return;n++;let im=new Image();im.decoding='async';im.src=u;warmed.set(u,im);if(im.decode)im.decode().catch(()=>{});smallArt(u,160,()=>{})};
 for(let k of (state.playerDeck||[]).slice(0,8))warm(k,false);for(let k of (state.infectionDeck||[]).slice(0,8))warm(k,true);for(let k of (state.revealed||[]))warm(k,true)}catch(e){}}
function render(){setTimeout(warmNext,0);{let nf=state.status==='playing'&&!['epidemic','setup','ended'].includes(state.phase)?fullNow():[];if(bmOn&&prevFull&&nf.some(i=>!prevFull.includes(i))&&!drawHide.size&&!fxCurrent&&!fxQueue.length&&!(drawQuietAt&&performance.now()-drawQuietAt<8000&&+$('fxSpeed').value>=0))playSound('blocked');prevFull=nf/* while cards are being drawn the hand-limit popup makes the sound */}if(bmOn){if(mode!==lastMode){lastMode=mode;modeState=state}else if(mode&&modeState!==state){mode='';lastMode=''}}syncChips();requestAnimationFrame(fitChoices);requestAnimationFrame(fitHands);let p=state.players[state.active];$('turnStatus').textContent=inLobby()?'Online lobby: waiting to start':state.phase==='setup'?'Choose starting cities':state.status!=='playing'?(state.status==='won'?'Victory':'Defeat — '+state.status.replace('lost: ','')):'Turn '+(state.turn-(holdActive!=null?1:0))+' · '+plabel(shownActive())+' · '+'Actions left: '+state.actions;
 $('phaseLabel').textContent=state.phase;$('footer').textContent='Player deck '+state.playerDeck.length+' · infection deck '+state.infectionDeck.length+' · Events in game: '+state.eventsInGame.map(k=>EVENTS[k]).join(', ')+' · seed '+state.seed+' · v'+UI_VERSION;
 $('outbreaks').textContent=shownOut()+'/8';$('rate').textContent=RATE[shownRate()];$('railsSupply').textContent=state.railSupply;$('waterSupply').textContent=state.waterSupply;drawSupply();
 let flags=[];if(state.goodSeason)flags.push('Good Season pending: next infection step draws 1 bottom card');if(state.phase==='infection'&&state.infectionFromBottom)flags.push('Good Season: drawing from the bottom');if(state.doubleRailUsed)flags.push('Railwayman double build used this turn');if(state.phase==='actions'&&p.role==='nurse'&&state.prevention===null)flags.push(state.actions===0?'Choose a region for the Nurse prevention token':'Nurse prevention token will be placed before drawing cards');$('flags').textContent=flags.join(' · ');
 let np=$('nextPhase'),nPend=state.phase==='actions'&&p.role==='nurse'&&state.prevention===null;np.hidden=['setup','ended'].includes(state.phase)||!mine(state.active);np.disabled=holdActive!=null||!!fxCurrent||fxQueue.length>0||fullNow().length>0&&state.phase!=='epidemic';np.textContent=nPend?'Place prevention token':state.phase==='actions'&&state.noRedraw?'End extra actions and continue the infection step':state.phase==='actions'?(p.role==='time_traveler'?(influx(state)?'End actions, move patients and start infection step':'End actions and start infection step'):(influx(state)?'End actions, move patients and draw cards':'End actions and draw cards')):state.phase==='epidemic'?'Resolve next Epidemic':'Infect next city · '+state.infectionRemaining+' left';
 fitLayout();drawAction();if(bmOn&&mode&&mode!=='peek'&&mode!=='purify'&&canAct())el('button',{className:'cancelMode',textContent:'Cancel',onclick:()=>{mode='';selectedCards=[];render()}},$('actionForm'));onlineHint();drawHands();updateStatus();paint();positionRing();updateTurnAlert()}
const BASE_TITLE=document.title;
let wasMyTurn=false;
function updateTurnAlert(){
  let myTurn=!!(typeof Net!=='undefined'&&Net.active&&Net.status==='connected'&&!inLobby()&&state&&state.status==='playing'&&(mine(state.active)||document.querySelector('#choiceDialog[open]')));
  document.title=myTurn?'Your turn · Iberia':BASE_TITLE;
  if(myTurn&&!wasMyTurn&&document.hidden)playPingTone(false);
  wasMyTurn=myTurn;
}

/* ---------- events ---------- */
// Drawn cards slide into the hand from the board side. The hand and the side panel clip their contents, so the sliding card is drawn as a copy in a layer above everything; the real card stays hidden until the copy arrives.
const slideGhosts=new Map();
{const r0=render;render=function(){let v=r0.apply(this,arguments);try{syncSlideGhosts()}catch(e){}return v}}
function syncSlideGhosts(){let now=performance.now(),seen=new Set();
 // each copy sits in its own full-screen layer; the layer cuts out the part of the stack covered by the cards below it, so the card tucks under them as it arrives (as before), but is whole while it is over the board
 let place=(k,b,w)=>{let r=b.getBoundingClientRect(),g=w.firstChild,cs=getComputedStyle(b),hole='';
  let below=[];for(let x=b.nextElementSibling;x;x=x.nextElementSibling)if(x.classList.contains('card')&&x.style.visibility!=='hidden'){let q=x.getBoundingClientRect();if(Math.abs(q.left-r.left)<r.width/2&&q.top>r.top+4)below.push(q)}
  if(below.length){let top=Math.min(...below.map(q=>q.top)),bot=Math.max(r.bottom,...below.map(q=>q.bottom));let hl=Math.min(...below.map(q=>q.left))-2,hr=Math.max(...below.map(q=>q.right))+2;hole=` M${hl} ${top} H${hr} V${bot+12} H${hl} Z`}
  w.style.clipPath=hole?`path(evenodd,"M0 0 H${innerWidth} V${innerHeight} H0 Z${hole}")`:'';
  g.style.cssText+=`;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background-image:${b.style.backgroundImage||cs.backgroundImage};background-size:${cs.backgroundSize};background-position:${cs.backgroundPosition};background-color:${cs.backgroundColor};border-radius:${cs.borderRadius};box-shadow:${cs.boxShadow}`;b.style.visibility='hidden'};
 for(let b of [...document.querySelectorAll('#app.bm .handCards .card.slideIn')]){let k=b.dataset.k,t=now-(slideIn.get(k)||0);b.classList.remove('slideIn');b.style.animationDelay='';if(!(t<900))continue;seen.add(k);
  let w=slideGhosts.get(k);
  if(!w){let r=b.getBoundingClientRect();w=el('div',{className:'slideLayer'},document.body);let g=el('div',{className:'slideGhost'},w);slideGhosts.set(k,w);g.style.setProperty('--sx',(-260*r.width/(b.offsetWidth||r.width))+'px');g.style.animationDelay=-t+'ms';setTimeout(()=>{w.remove();slideGhosts.delete(k);for(let x of document.querySelectorAll('.handCards .card'))if(x.dataset.k===k)x.style.visibility=''},Math.max(0,900-t))}
  place(k,b,w)}
 for(let [k,w] of slideGhosts)if(!seen.has(k)){let b=[...document.querySelectorAll('#app.bm .handCards .card')].find(x=>x.dataset.k===k);if(!b){w.remove();slideGhosts.delete(k)}else place(k,b,w)}}
function eventForm(card,box,seat,onChange){let m={},n=state.players.length,activeLabel=null,refresh=()=>{box.replaceChildren();build();onChange&&onChange();requestAnimationFrame(()=>fitEventDialog())};m._auto={};
 // Board view: choose cities / railway lines on the map; the dialog sits in the side strip and says what to click
 function mapField(label,o){let row=el('div',{className:'field mapFld'},box);el('div',{className:'label',textContent:label},row);el('p',{className:'detail',textContent:o.text},row);
  let activate=()=>{activeLabel=label;mapPick={kind:o.kind,options:new Set(o.options),selected:new Set(o.selected||[]),ev:true,hover:null,pick:v=>{o.onPick(v)}};paint()};
  if(!o.options.length)return;
  if(activeLabel===label||(o.auto&&!m._auto[label])){m._auto[label]=true;activate();row.classList.add('picking')}else el('button',{type:'button',className:'action',textContent:o.btn||'Pick on the map',onclick:activate},row)}
 function cubeBtns(c,cols,done){let r=el('div',{className:'field cubePick'},box);el('div',{className:'label',textContent:C[c].name},r);let w=el('div',{className:'cubeRow'},r);for(let k of cols){let b=el('button',{type:'button',className:'cubeBtn',title:k+' cube',onclick:()=>done(k)},w);el('img',{src:asset('tokens/cube-'+k)||'',alt:k+' cube'},b);let n=state.cubes[c][k];if(n>1)el('b',{textContent:n},b)}}
 function cubeChips(list){if(!list.length)return;let r=el('div',{className:'cubeChips'},box);for(let [c,k] of list){let x=el('span',{className:'chip',title:C[c].name+' · '+k+' cube'},r);el('img',{src:asset('tokens/cube-'+k)||'',alt:k+' cube'},x);x.append(C[c].name)}}
 function endPick(){activeLabel=null;if(mapPick&&mapPick.ev){mapPick=null;paint()}}
 function build(){if(!(activeLabel))endPick();el('div',{className:'eventText',textContent:EVENT_TEXT[card]},box);
 if(card==='government_mobilization'){m.moves=m.moves||state.players.map(()=>({type:'',to:'',card:''}));state.players.forEach((q,i)=>{let mv=m.moves[i];if(bmOn){let reach=new Map();for(let c of MAP.cities){if(c.id===q.city)continue;let t=EDGES.has(edgeKey(q.city,c.id))?'carriage':railReach(state,q.city).has(c.id)?'train':(C[q.city].port&&c.port&&(q.role==='sailor'||q.hand.some(k=>C[k]?.color===c.color)))?'ship':null;if(t)reach.set(c.id,t)}
 if(mv.to&&!reach.has(mv.to)){mv.to='';mv.type='';mv.card=''}let means={carriage:'carriage / boat',train:'train',ship:'ship'};
 mapField(plabel(i)+' in '+C[q.city].name,{kind:'city',options:[...reach.keys()],selected:mv.to?[mv.to]:[],btn:mv.to?'Choose a different destination':'Move to…',text:mv.to?'Moves to '+C[mv.to].name+' by '+means[mv.type]+'.':'Stays where they are.',onPick:v=>{mv.to=v;mv.type=reach.get(v);mv.card='';if(mv.type==='ship'&&q.role!=='sailor')mv.card=q.hand.find(k=>C[k]?.color===C[v].color)||'';endPick();refresh()}});
 if(mv.to){el('button',{type:'button',textContent:'Stay instead',onclick:()=>{mv.to='';mv.type='';mv.card='';refresh()}},box);if(mv.type==='ship'&&q.role!=='sailor'){let cs=q.hand.filter(k=>C[k]?.color===C[mv.to].color).map(k=>[k,C[k].name]);if(cs.length>1)field('Discard','gm_c'+i,cs,mv.card,v=>mv.card=v,box)}}return}
  let row=el('div',{className:'seatRow'},box);let types=[['','Stay'],['carriage','Carriage / boat'],['train','Train'],['ship','Ship']];field(plabel(i)+' in '+C[q.city].name,'gm_t'+i,types,mv.type,v=>{mv.type=v;mv.to='';refresh()},row);if(mv.type){let dests=MAP.cities.filter(c=>{if(c.id===q.city)return false;if(mv.type==='carriage')return EDGES.has(edgeKey(q.city,c.id));if(mv.type==='train')return railReach(state,q.city).has(c.id);return C[q.city].port&&c.port&&(q.role==='sailor'||q.hand.some(k=>C[k]?.color===c.color))}).map(c=>[c.id,c.name]);if(!dests.length)el('p',{className:'detail',textContent:'No destination by that means.'},row);else if(bmOn){if(!dests.some(([v])=>v===mv.to))mv.to='';mapField(plabel(i)+' destination',{kind:'city',options:dests.map(x=>x[0]),selected:mv.to?[mv.to]:[],text:mv.to?C[mv.to].name:'Click the destination on the map.',auto:true,onPick:v=>{mv.to=v;endPick();refresh()}});if(mv.type==='ship'&&q.role!=='sailor'&&mv.to){let cs=q.hand.filter(k=>C[k]?.color===C[mv.to].color).map(k=>[k,C[k].name]);if(!cs.some(([v])=>v===mv.card))mv.card=cs[0]?.[0];field('Discard','gm_c'+i,cs,mv.card,v=>mv.card=v,box)}}else{if(!dests.some(([v])=>v===mv.to))mv.to=dests[0][0];field('Destination','gm_d'+i,dests,mv.to,v=>{mv.to=v;refresh()},row);if(mv.type==='ship'&&q.role!=='sailor'){let cs=q.hand.filter(k=>C[k]?.color===C[mv.to].color).map(k=>[k,C[k].name]);if(!cs.some(([v])=>v===mv.card))mv.card=cs[0]?.[0];field('Discard','gm_c'+i,cs,mv.card,v=>mv.card=v,box)}}}});el('p',{className:'detail',textContent:'Ship travel still discards a matching City card (except for the Sailor).'},box)}
 if(card==='hospital_founding'){if(bmOn){m.city=m.city||'';mapField('Hospital city',{kind:'city',options:cityItems().map(x=>x[0]),selected:m.city?[m.city]:[],text:m.city?C[m.city].name+' ('+DISEASES[C[m.city].color]+' hospital)':'Click a city on the map.',auto:true,onPick:v=>{m.city=v;endPick();refresh();setTimeout(()=>$('eventConfirm').click(),0)}})}else{m.city=m.city||cityItems()[0][0];field('Hospital city','ev_city',cityItems(),m.city,v=>m.city=v,box)}}
 if(card==='mail_correspondence'){m.seatA=m.seatA??0;m.seatB=m.seatB??1;field('First player','mc_a',seatItems(),m.seatA,v=>{m.seatA=+v;m.cardA=null;refresh()},box);let ha=state.players[m.seatA].hand.filter(k=>!(m.seatA===seat&&k===card));if(!ha.includes(m.cardA))m.cardA=ha[0];field('Card they give','mc_ca',ha.map(k=>[k,cardName(k)]),m.cardA,v=>m.cardA=v,box);field('Second player','mc_b',seatItems(i=>i!==m.seatA),m.seatB,v=>{m.seatB=+v;m.cardB=null;refresh()},box);if(m.seatB===m.seatA){m.seatB=(m.seatA+1)%n;refresh();return}let hb=state.players[m.seatB].hand.filter(k=>!(m.seatB===seat&&k===card));if(!hb.includes(m.cardB))m.cardB=hb[0];field('Card they give','mc_cb',hb.map(k=>[k,cardName(k)]),m.cardB,v=>m.cardB=v,box)}
 if(card==='new_rails'||card==='ring_railroads'){let max=card==='new_rails'?2:3;let opts=MAP.connections.filter(e=>e.railway_allowed&&!state.rails.includes(edgeKey(e.a,e.b))&&(card==='new_rails'||C[e.a].port&&C[e.b].port)).map(e=>[edgeKey(e.a,e.b),C[e.a].name+' ↔ '+C[e.b].name]).sort((a,b)=>a[1].localeCompare(b[1]));m.routes=m.routes||[];if(bmOn){let cap=Math.min(max,state.railSupply),ch=m.routes.filter(Boolean);if(cap){mapField('Railroads',{kind:'edge',options:opts.map(x=>x[0]),selected:ch,text:ch.length?ch.map(k=>{let [a,b]=k.split('|');return C[a].name+' ↔ '+C[b].name}).join(' · ')+' ('+ch.length+'/'+cap+')':'Click up to '+cap+' railway lines on the map.',auto:true,onPick:v=>{m.routes=m.routes.includes(v)?m.routes.filter(x=>x!==v):m.routes.length<cap?[...m.routes,v]:m.routes;onChange&&onChange();refresh()}});if(ch.length)el('button',{type:'button',textContent:'Clear',onclick:()=>{m.routes=[];refresh()}},box)}}else for(let i=0;i<Math.min(max,state.railSupply);i++){field('Railroad '+(i+1),'rr'+i,[['','—'],...opts],m.routes[i]||'',v=>{m.routes[i]=v;onChange&&onChange()},box)}}
 if(card==='overseas_migration'||card==='science_triumph'){if(card==='science_triumph'){let fillRem=rid=>{m.rem={};if(!rid)return;for(let c of R[rid].adjacent_cities){let cols=COLORS.filter(k=>state.cubes[c][k]);if(cols.length)m.rem[c]=cols.slice().sort((a,b)=>(state.cubes[c][b]-state.cubes[c][a])||(b===C[c].color)-(a===C[c].color))[0]}};m.region=m.region||'';if(bmOn)mapField('Region',{kind:'region',options:MAP.regions.map(x=>x.id),selected:m.region?[m.region]:[],btn:m.region?'Choose a different region':'Pick on the map',text:m.region?R[m.region].adjacent_cities.map(k=>C[k].name).join(', '):'Click a region on the map.',auto:!m.region,onPick:v=>{m.region=v;fillRem(v);endPick();refresh()}});else{let rb=el('div',{className:'field'},box);el('div',{className:'label',textContent:'Region'},rb);el('p',{className:'detail',textContent:m.region?R[m.region].adjacent_cities.map(k=>C[k].name).join(', '):'No region chosen yet.'},rb);el('button',{type:'button',textContent:m.region?'Choose a different region on the map':'Choose a region on the map',onclick:async()=>{$('eventDialog').close();let r=await choose('Science Triumph: click a region on the map',MAP.regions.map(x=>x.id),MAP.regions.map(x=>x.adjacent_cities.map(k=>C[k].name).join(', ')),false,'science_triumph');showDialog('eventDialog');if(r){m.region=r;fillRem(r);refresh()}}},rb)}m.rem=m.rem||{};let any=false;if(bmOn&&m.region){let cs=R[m.region].adjacent_cities.filter(c=>COLORS.some(k=>state.cubes[c][k]));any=cs.length>0;if(any){let ch=cs.filter(c=>m.rem[c]).map(c=>[c,m.rem[c]]);el('div',{className:'label',textContent:'Removing 1 cube from each city'},box);cubeChips(ch);let multi=cs.filter(c=>COLORS.filter(k=>state.cubes[c][k]).length>1);if(multi.length){el('p',{className:'detail',textContent:'Choose which cube to remove where more than one is present:'},box);for(let c of multi)cubeBtns(c,COLORS.filter(k=>state.cubes[c][k]),k=>{m.rem[c]=k;refresh()})}}}for(let c of (bmOn?[]:m.region?R[m.region].adjacent_cities:[])){let cols=COLORS.filter(k=>state.cubes[c][k]);if(!cols.length)continue;any=true;field(C[c].name,'st_'+c,[['','Leave'],...cols.map(k=>[k,'Remove 1 '+k+' cube'])],m.rem[c]||'',v=>m.rem[c]=v,box)}if(m.region&&!any)el('p',{className:'detail',textContent:'No cubes in that region.'},box)}else{let items=[['','—']];for(let c of MAP.cities)for(let k of COLORS)if(state.cubes[c.id][k])items.push([c.id+'|'+k,C[c.id].name+' · '+k+' cube'+(state.cubes[c.id][k]>1?'s':'')+' ('+state.cubes[c.id][k]+')']);m.cubes=m.cubes||['',''];if(bmOn){let ch=m.cubes.filter(Boolean),cs=MAP.cities.filter(c=>COLORS.some(k=>state.cubes[c.id][k])).map(c=>c.id);mapField('Cubes to remove',{kind:'city',options:cs,selected:ch.map(x=>x.split('|')[0]),text:ch.length?'Removing ('+ch.length+'/2):':'Click up to 2 cities to take one cube from each pick.',auto:true,onPick:c=>{if(ch.length>=2)return;let cols=COLORS.filter(k=>(state.cubes[c][k]||0)-ch.filter(x=>x===c+'|'+k).length>0);if(!cols.length)return;if(cols.length===1){m.cubes=[...ch,c+'|'+cols[0]];while(m.cubes.length<2)m.cubes.push('');m.pend=null}else m.pend=c;refresh()}});cubeChips(ch.map(x=>x.split('|')));if(m.pend){let c=m.pend;cubeBtns(c,COLORS.filter(k=>(state.cubes[c][k]||0)-ch.filter(x=>x===c+'|'+k).length>0),k=>{m.cubes=[...ch,c+'|'+k];while(m.cubes.length<2)m.cubes.push('');m.pend=null;refresh()})}if(ch.length)el('button',{type:'button',textContent:'Clear',onclick:()=>{m.cubes=['',''];m.pend=null;refresh()}},box)}else{field('Cube 1','om1',items,m.cubes[0],v=>m.cubes[0]=v,box);field('Cube 2','om2',items,m.cubes[1],v=>m.cubes[1]=v,box)}}}
 if(card==='purify_water'&&bmOn){let cap=Math.min(2,state.waterSupply),ch=(m.regions||[]).filter(Boolean);m.regions=ch;if(cap){mapField('Regions',{kind:'region',options:MAP.regions.map(x=>x.id),selected:ch,text:ch.length?ch.map(r=>regionLabel(r)).join(' · ')+' ('+ch.length+'/'+cap+')':'Click up to '+cap+' regions on the map.',auto:true,onPick:v=>{m.regions=m.regions.includes(v)?m.regions.filter(x=>x!==v):m.regions.length<cap?[...m.regions,v]:m.regions;onChange&&onChange();refresh()}});if(ch.length)el('button',{type:'button',textContent:'Clear',onclick:()=>{m.regions=[];refresh()}},box)}}
 else if(card==='purify_water'){m.regions=m.regions||['',''];for(let i=0;i<Math.min(2,state.waterSupply);i++){let rb=el('div',{className:'field'},box);el('div',{className:'label',textContent:'Token '+(i+1)},rb);el('p',{className:'detail',textContent:m.regions[i]?'Placed in the region of '+R[m.regions[i]].adjacent_cities.map(k=>C[k].name).join(', '):'Not placed yet.'},rb);
  el('button',{type:'button',textContent:m.regions[i]?'Choose a different region on the map':'Choose a region on the map',onclick:async()=>{$('eventDialog').close();let r=await choose('Purify Water: click a region on the map for token '+(i+1),MAP.regions.map(x=>x.id),MAP.regions.map(x=>x.adjacent_cities.map(k=>C[k].name).join(', ')),false,'purify_water');showDialog('eventDialog');if(r){m.regions[i]=r;refresh()}}},rb);if(m.regions[i])el('button',{type:'button',textContent:'Clear',onclick:()=>{m.regions[i]='';refresh()}},rb)}}
 if(card==='second_chance'){let c=state.players[seat].city;if(state.discard.includes(c))el('p',{className:'detail',textContent:'Takes '+C[c].name+' from the discard pile into '+plabel(seat)+'’s hand.'},box)}
 if(card==='ships_arrive'){if(bmOn){m.city=m.city||'';mapField('Port city',{kind:'city',options:cityItems(c=>c.port).map(x=>x[0]),selected:m.city?[m.city]:[],text:m.city?C[m.city].name:'Click a port city on the map.',auto:true,onPick:v=>{m.city=v;endPick();refresh()}})}else{m.city=m.city||cityItems(c=>c.port)[0][0];field('Port city','sa_c',cityItems(c=>c.port),m.city,v=>m.city=v,box)}m.seats=m.seats||[];let who=el('div',{className:'field'},box);el('div',{className:'label',textContent:'Who travels there?'},who);state.players.forEach((q,i)=>check(plabel(i)+' (in '+C[q.city].name+')',m.seats.includes(i),v=>{m.seats=v?[...m.seats,i]:m.seats.filter(x=>x!==i);onChange&&onChange()},who))}
 if(card==='telegraph_message'){m.from=m.from??seat;m.to=m.to??(seat+1)%n;field('Giver','tm_f',seatItems(),m.from,v=>{m.from=+v;m.cards=[];if(m.to===m.from)m.to=(m.from+1)%n;refresh()},box);field('Receiver','tm_t',seatItems(i=>i!==m.from),m.to,v=>{m.to=+v;refresh()},box);m.cards=m.cards||[];let pk=el('div',{className:'cardPicker'},box);el('div',{className:'label',textContent:'Choose 1 or 2 City cards ('+m.cards.length+'/2)'},pk);for(let k of state.players[m.from].hand.filter(k=>C[k]))el('button',{className:'miniCard '+C[k].color+(m.cards.includes(k)?' selected':''),textContent:C[k].name,onclick:()=>{m.cards=m.cards.includes(k)?m.cards.filter(x=>x!==k):m.cards.length<2?[...m.cards,k]:m.cards;refresh()}},pk)}
 if(card==='travel_day_night'){m.seat=m.seat??seat;field('Pawn','td_s',seatItems(),m.seat,v=>{m.seat=+v;refresh()},box);let items=byCubes(cityItems(c=>c.id!==state.players[m.seat].city).map(x=>x[0])).map(k=>[k,C[k].name+cubeNote(k)]);if(bmOn){if(!items.some(([v])=>v===m.to))m.to='';mapField('Destination',{kind:'city',options:items.map(x=>x[0]),selected:m.to?[m.to]:[],text:m.to?C[m.to].name:'Click a destination city on the map.',auto:true,onPick:v=>{m.to=v;endPick();refresh()}})}else{if(!items.some(([v])=>v===m.to))m.to=items[0][0];field('Destination','td_c',items,m.to,v=>m.to=v,box)}}
 if(card==='when_plans_were_good'){let evs=state.discard.filter(k=>EVENTS[k]&&k!=='when_plans_were_good');if(!evs.length){el('p',{className:'detail',textContent:'No Event cards are in the discard pile yet.'},box);return}if(!evs.includes(m.event)){m.event=evs[0];m.inner=null}field('Event to replay','wp_e',evs.map(k=>[k,EVENTS[k]]),m.event,v=>{m.event=v;m.inner=null;refresh()},box);let sub=el('div',{style:'border-left:3px solid #4f8a4a;padding-left:8px;display:grid;gap:6px'},box);m.inner=m.inner||eventForm(m.event,sub,seat,onChange)}
 }
 build();
 return {card,missing(a){if(card==='hospital_founding'&&!a.city)return 'Click a city on the map first.';if((card==='new_rails'||card==='ring_railroads')&&state.railSupply>0&&!(a.routes&&a.routes.length))return 'Click at least one railway line on the map first.';if(card==='ships_arrive'&&!a.city)return 'Click a port city on the map first.';if(card==='ships_arrive'&&!(a.seats&&a.seats.length))return 'Choose at least one pawn first.';if(card==='telegraph_message'&&state.players[a.from]?.hand.some(k=>C[k])&&!(a.cards&&a.cards.length))return 'Choose 1 or 2 City cards first.';if(card==='travel_day_night'&&!a.to)return 'Click a destination on the map first.';if(card==='science_triumph'&&!a.region)return 'Choose a region on the map first.';if(card==='when_plans_were_good'){if(!a.event)return 'No Event cards are in the discard pile yet.';return m.inner&&m.inner.missing?m.inner.missing(a.inner||{}):null}return null},get args(){let a={};
  if(card==='government_mobilization')a.moves=m.moves.map((mv,i)=>mv.type&&mv.to?{seat:i,type:mv.type,to:mv.to,card:mv.card}:null).filter(Boolean);
  if(card==='hospital_founding')a.city=m.city;
  if(card==='mail_correspondence')Object.assign(a,{seatA:m.seatA,cardA:m.cardA,seatB:m.seatB,cardB:m.cardB});
  if(card==='new_rails'||card==='ring_railroads')a.routes=m.routes.filter(Boolean);
  if(card==='overseas_migration')a.cubes=m.cubes.filter(Boolean).map(x=>{let [city,color]=x.split('|');return {city,color}});
  if(card==='science_triumph'){a.region=m.region;a.removals=Object.entries(m.rem).filter(([,v])=>v).map(([city,color])=>({city,color}))}
  if(card==='purify_water')a.regions=m.regions.filter(Boolean);
  if(card==='ships_arrive'){a.city=m.city;a.seats=m.seats.slice()}
  if(card==='telegraph_message')Object.assign(a,{from:m.from,to:m.to,cards:m.cards.slice()});
  if(card==='travel_day_night')Object.assign(a,{seat:m.seat,to:m.to});
  if(card==='when_plans_were_good'){a.event=m.event;a.inner=m.inner?m.inner.args:{}}
  return a},consentNeeded(a){a=a||this.args;let c=card==='when_plans_were_good'?a.event:card,x=card==='when_plans_were_good'?a.inner:a;if(c==='mail_correspondence')return 'Do '+plabel(x.seatA)+' and '+plabel(x.seatB)+' agree to swap these cards?';if(c==='telegraph_message')return state.players[x.to]?.name+': do you accept these cards?';if(c==='ships_arrive'&&x.seats&&x.seats.some(i=>i!==seat))return 'Do the moved players agree to travel to '+C[x.city]?.name+'?';if(c==='travel_day_night'&&x.seat!==seat)return plabel(x.seat)+': do you agree to move to '+C[x.to]?.name+'?';return null}}}
let evSeat=null;
function openEvent(seat,card,fromRole){evSeat=seat;dismissHandAlert();if(busy&&!['setup','ended'].includes(state.phase)&&mine(seat)){notice('Finish the question or animation in progress first, then play the Event.',true);return}if(['setup','ended'].includes(state.phase)||busy||!mine(seat))return;
 if(['good_season','one_more_day','second_chance'].includes(card)&&!(card==='second_chance'&&!state.discard.includes(state.players[seat].city)&&!state.players[seat].city2)){perform({type:'event',seat,card,args:{},...(fromRole?{fromRole:true}:{})});return}
 let box=$('eventForm');box.replaceChildren();$('eventError').hidden=true;$('eventTitle').textContent=plabel(seat)+': '+EVENTS[card];let cq=$('eventConsent'),btn=$('eventConfirm'),f;
 let setConsent=(c,a)=>{let tgt=c==='when_plans_were_good'?a.inner:a,ec=c==='when_plans_were_good'?a.event:c;if(tgt&&['mail_correspondence','telegraph_message','ships_arrive','travel_day_night'].includes(ec))tgt.consent=true};
 let upd=()=>{if(!f)return;let q=null;try{let A=f.args;if(!(f.missing&&f.missing(A)))q=f.consentNeeded(A)}catch(e){}cq.textContent=q||'';cq.hidden=!q;let em='';try{let A2=f.args,mm2=f.missing&&f.missing(A2);let pq=state.players[seat];if(pq.role==='professor'){let near=new Set(C[pq.city].region_ids.flatMap(r=>R[r].adjacent_cities).map(k=>C[k].color));if(!pq.hand.some(k=>C[k]&&near.has(C[k].color)))em='The University Professor needs a City card matching the disease of a city in an adjacent region to play an Event, and has none right now.'}if(!em&&!mm2){let A3=JSON.parse(JSON.stringify(A2));setConsent(card,A3);transact(state,{type:'event',seat,card,args:A3,choices:[],...(fromRole?{fromRole:true}:{})})}}catch(e){if(!e.needChoice&&e.message)em=e.message}let ee=$('eventError');if(em){ee.textContent=em;ee.hidden=false}else ee.hidden=true;let st=[...box.querySelectorAll('.field>.label,.cardPicker>.label')].filter(e=>e.parentElement.style.display!=='none').length+1;btn.textContent=(st>1?st+'. ':'')+(q?'Everyone agrees — Play Event':'Play Event')};
 f=eventForm(card,box,seat,upd);box.onchange=upd;upd();
 btn.onclick=async()=>{let args=f.args,mm=f.missing&&f.missing(args);if(mm){notice(mm,true);return}setConsent(card,args);$('eventDialog').close();lastError='';if(!await perform({type:'event',seat,card,args,...(fromRole?{fromRole:true}:{})})){showDialog('eventDialog');let er=$('eventError');er.textContent=lastError||'Could not play this Event right now.';er.hidden=false}else $('eventError').hidden=true};showDialog('eventDialog')}

/* ---------- wiring ---------- */
function fitEventDialog(){let d=$('eventDialog');if(!d.open||!d.classList.contains('sideDialog'))return;let r=d.getBoundingClientRect(),t=parseFloat(d.style.top)||r.top,over=r.bottom-(innerHeight-8);if(over>0)d.style.top=Math.max(8,t-over)+'px'}
let evOpenedAt=0;
function showDialog(id){let d=$(id);if(d.open)return;if(id==='eventDialog'){evOpenedAt=Date.now();setTimeout(()=>hintPend($('eventTitle').textContent+' (choosing options)',evSeat),0)}if(bmOn&&id==='eventDialog'){d.classList.add('sideDialog');dragOff.ev=[0,0];d.style.translate='';d.show();let bf=$('boardFrame').getBoundingClientRect();let w=Math.min(300*uiK,bf.width-24);d.style.width=w/uiK+'px';d.style.left=(bf.right-w-12)+'px';d.style.right='auto';d.style.bottom='auto';d.style.top=Math.max(bf.top+8,Math.min(bf.top+bf.height*.36,innerHeight-Math.min(innerHeight*.6,460*uiK)-8))+'px';addGrips();requestAnimationFrame(()=>fitEventDialog())}else{d.classList.remove('sideDialog');d.showModal()}}
$('eventDialog').addEventListener('close',()=>{hintPend(null,evSeat);if(!$('eventDialog').open&&mapPick&&mapPick.ev){mapPick=null;paint()}})
function showDiscardPile(slot){
 let isInf=slot==='infDisc',raw=isInf?(infPending.length?state.infectionDiscard.filter(k=>!infPending.includes(k)):state.infectionDiscard):state.discard,cards=raw.slice().reverse();
 let risk=isInf?(state.atRisk||[]).filter(k=>!infPending.includes(k)).slice().sort((a,b)=>C[a].name.localeCompare(C[b].name)):[];
 $('discardTitle').textContent=(isInf?'Infection discard pile':'Player discard pile')+(cards.length?' ('+cards.length+')':'');
 let box=$('discardContent');box.replaceChildren();
 let addRow=(ol,k,idx,numbered=true)=>{
  let cls='discardRow',meta='';
  if(C[k]){cls+=' '+C[k].color;meta=DISEASES[C[k].color]}
  else if(EVENTS[k]){cls+=' event';meta='Event'}
  else if(String(k).startsWith('epidemic')){cls+=' epidemic';meta='Epidemic'}
  let li=el('li',{className:'discardItem'},ol);
  if(numbered)el('span',{className:'dNum',textContent:(idx+1)+'.'},li);
  let row=el('div',{className:cls},li);
  if(C[k]){row.onmouseenter=()=>hoverCity(k);row.onmouseleave=()=>hoverCity(null)}
  el('span',{className:'dName',textContent:cardName(k)},row);
  if(C[k]){let w=el('span',{className:'chipCubes'},row);for(let col of COLORS)cubeIcons(col,state.cubes[k][col]||0,w)}
  if(meta)el('span',{className:'dMeta',textContent:meta},row);
 };
 if(risk.length){
  let rb=el('div',{className:'discardRiskBox'},box);
  el('p',{className:'discardRiskTitle',textContent:'At risk next · from last Epidemic ('+risk.length+')'},rb);
  el('p',{className:'discardSub',textContent:'Shuffled onto the top of the Infection deck and not yet drawn again'},rb);
  let rol=el('ul',{className:'discardList'},rb);
  risk.forEach((k,i)=>addRow(rol,k,i,false));
 }
 if(!cards.length){el('p',{className:'detail',textContent:risk.length?'None drawn yet since the last Epidemic.':'Empty'},box)}
 else{
  el('p',{className:'discardSub',textContent:isInf?'Drawn since last Epidemic ('+cards.length+') · Most recent first':'Most recent first'},box);
  let ol=el('ol',{className:'discardList'},box);
  cards.forEach((k,i)=>addRow(ol,k,i));
 }
 let d=$('discardDialog');dragOff.disc=[0,0];d.style.translate='';
 d.onclose=()=>hoverCity(null);
 showDialog('discardDialog');box.scrollTop=0;box.parentElement.scrollTop=0;
}
for(let d of document.querySelectorAll('dialog:not(#discardDialog)')){let b=document.createElement('div');b.className='dlgBody';while(d.firstChild)b.appendChild(d.firstChild);d.appendChild(b)}
for(let id of ['menu','eventDialog','logDialog','discardDialog','onlineDialog']){let d=$(id);d.addEventListener('click',e=>{if(e.target!==d||d.classList.contains('sideDialog'))return;let r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})}
document.addEventListener('click',e=>{let d=$('eventDialog');if(!d.open||!d.classList.contains('sideDialog')||Date.now()-evOpenedAt<80)return;if(e.target.closest('#eventDialog,#choiceDialog,[data-arm="hit"],[data-regpick],.reachDot,.edgeCand'))return;d.close()});
$('confirm').onclick=async()=>{let cmd=await makeCmd();if(cmd)perform(cmd)};
$('begin').onclick=()=>perform({type:'start',...(Net.active?{}:{cities:state.players.map((_,i)=>sel['start'+i])}),first:+$('firstPlayer').value});
$('nextPhase').onclick=async()=>{if(fxCurrent||fxQueue.length)return;if(state.phase==='actions'){let np=state.players[state.active]?.role==='nurse'&&state.prevention===null;if(state.actions>0){let tt=state.players[state.active].role==='time_traveler',n=state.actions;if(!await ask('You still have '+n+' action'+(n>1?'s':'')+' left. End your actions now and '+(np?'place your prevention token?':tt?'start the infection step?':'draw two Player cards?')))return}if(np){if(bmOn&&nurseNeedsPlace()){let p0=state.players[state.active];if(C[p0.city].region_ids.length===1){await perform({type:'nurse',region:C[p0.city].region_ids[0]});return}document.querySelectorAll('#areas [data-regpick]').forEach(el=>el.animate([{fillOpacity:.2},{fillOpacity:.55},{fillOpacity:.2}],{duration:500,iterations:2}));return}await perform({type:'nurse'});return}}perform({type:state.phase==='actions'?'draw':state.phase==='epidemic'?'epidemic':'infect'})};
$('menuButton').onclick=()=>{syncChips();if(typeof Video!=='undefined'&&Video.refreshDevices)Video.refreshDevices();showDialog('menu')};
// Summary shown at the top of the log (final results once the game has ended) and written into the saved log file.
function gameStats(){let cap=k=>k[0].toUpperCase()+k.slice(1),end=state.status!=='playing',res=state.research.map(k=>DISEASES[k]).join(', ')||'none',cubes=COLORS.map(k=>cap(k)+' '+state.supply[k]).join(' · ');
 let head=state.status==='won'?'Victory — all four diseases researched':state.status==='playing'?'Game in progress':'Defeat — '+state.status.replace('lost: ','');
 return {title:end?'Final results: '+head:'Game so far',rows:[['Turn',state.turn],['Outbreaks',state.outbreaks+' of 8'],['Infection rate',RATE[state.rateIndex]],['Diseases researched',state.research.length+' of 4 ('+res+')'],['Cubes left in supply',cubes],['Hospitals',COLORS.filter(k=>state.hospitals[k]).map(k=>DISEASES[k]+' hospital in '+C[state.hospitals[k]].name).join(' · ')||'none'],['Railroads built',state.rails.length],['Purification tokens left',state.waterSupply],...(challengeText(state.challenges)?[['Challenges',challengeText(state.challenges)]]:[]),['Player deck left',state.playerDeck.length],['Players',state.players.map(q=>q.name===roleName(q.role)?q.name:q.name+' ('+roleName(q.role)+')').join(' · ')],['Seed',state.seed]]}}
const REWIND_KEY='iberia-before-rewind';
function rewindBackup(){try{let b=JSON.parse(localStorage.getItem(REWIND_KEY)||'null');return b&&b.state&&b.state.seed===state.seed?b:null}catch(e){return null}}
function fixRails(s){let bad=(s.rails||[]).filter(k=>!(EDGES.get(k)&&EDGES.get(k).railway_allowed));if(bad.length){s.rails=s.rails.filter(k=>!bad.includes(k));s.railSupply+=bad.length}return s}
function applyEnvelope(o){state=o.state;fixRails(state);commands=Array.isArray(o.commands)?o.commands:[];history=[];mode='';selectedCards=[];resetFx();recompute();render();autosave()}
function computeRewind(idx,line){
 if(!(idx>=0&&idx<state.log.length)||(line!=null&&state.log[idx]!==line))return {ok:false,error:'That point in the game is no longer there'};
 let m=/^Turn (\d+)/.exec(state.log[idx]);if(!m)return {ok:false,error:'You can go back to the start of a turn'};
 let s,k=-1,keep=null;
 try{s=initial(state.seed,state.difficulty,state.players.map(p=>p.role),state.challenges);if(s.log.length>idx){k=0;keep=s}
  for(let i=0;i<commands.length;i++){s=transact(s,commands[i]);if(k<0&&s.log.length>idx){k=i+1;keep=s}}
 }catch(e){return {ok:false,error:'Could not replay this game from the beginning ('+(e.message||'unknown problem')+'). Nothing was changed.'}}
 if(JSON.stringify(s)!==JSON.stringify(state)||!keep)return {ok:false,error:'Replaying the saved moves did not reproduce this game exactly, so going back is not safe here. Nothing was changed.'};
 return {ok:true,keep,cmds:commands.slice(0,k),label:'Turn '+m[1]}}
async function rewindToLine(idx){
 if(busy)return;
 let line=state.log[idx]||'',m=/^Turn (\d+)/.exec(line),label=m?'Turn '+m[1]:'this point';
 if(Net.active){
  if(!await ask('Ask everyone to go back to the start of '+label+'? Every other player will be asked to agree. If they all do, everything played after that point is undone for everyone.'))return;
  notice('Asking the other players…');let r=await Net.rewind(idx,line);
  if(r.ok){$('logDialog').close();notice('Went back to the start of '+label+'.')}else notice(r.error||'Could not go back.',true);return}
 if(!await ask('Go back to the start of '+label+'? Everything played after it is removed. The game as it is now is kept, so you can bring it back with "Undo going back" in the log.'))return;
 let r=computeRewind(idx,line);if(!r.ok){notice(r.error,true);return}
 try{localStorage.setItem(REWIND_KEY,JSON.stringify(envelope()))}catch(e){}
 invariant(r.keep);applyEnvelope({state:r.keep,commands:r.cmds});$('logDialog').close();
 notice('Went back to the start of '+label+'. Open the log and choose "Undo going back" to return to the later game.')}
function undoRewind(){let b=rewindBackup();if(!b){notice('Nothing to undo.',true);return}applyEnvelope(b);try{localStorage.removeItem(REWIND_KEY)}catch(e){}$('logDialog').close();notice('Returned to the game as it was before going back.')}
function logText(){let g=gameStats();return 'Iberia game log\n'+g.title+'\n'+g.rows.map(r=>r[0]+': '+r[1]).join('\n')+'\n\n'+state.log.join('\n')+'\n\nPlayer discard pile: '+state.discard.map(cardName).join(', ')+'\nInfection discard pile: '+state.infectionDiscard.map(cardName).join(', ')+'\n'}
function saveLog(){let u=URL.createObjectURL(new Blob([logText()],{type:'text/plain'})),a=el('a',{href:u,download:'iberia-log-turn'+state.turn+'.txt'});a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('logButton').onclick=()=>{let box=$('logContent');box.replaceChildren();{let g=gameStats(),sb=el('div',{className:'statsBox'+(state.status!=='playing'?' final':'')},box);el('h3',{textContent:g.title},sb);for(let [k,v] of g.rows){let r=el('div',{className:'statRow'},sb);el('b',{textContent:k},r);el('span',{textContent:String(v)},r)}el('button',{type:'button',textContent:'Save log as a text file',onclick:saveLog},sb);if(!Net.active&&rewindBackup())el('button',{type:'button',textContent:'Undo going back',onclick:undoRewind},sb)}let list=el('div',{className:'logList'},box),sub=false;let base=Math.max(0,state.log.length-250);for(let [li,t] of state.log.slice(-250).map((t,j)=>[base+j,t])){let lv;if(/^(Turn \d+:|New game|First player:)/.test(t)){lv=0;sub=false}else if(/^(Infect |Epidemic)/.test(t)){lv=1;sub=true}else if(sub&&/^(Outbreak \d|Purification in|Prevention token protects)/.test(t))lv=2;else{lv=1;sub=false}let ld=el('div',{className:'logL l'+lv,textContent:t},list);if(lv===0&&/^Turn \d+/.test(t)&&li<state.log.length-1&&state.status!=='setup'&&state.phase!=='setup')el('button',{type:'button',className:'rewindBtn',textContent:'↶ Back to here',title:'Go back to the start of this turn',onclick:()=>rewindToLine(li)},ld)}for(let [title,cards] of [['Player discard pile',state.discard],['Infection discard pile',state.infectionDiscard],['Events in this game',state.eventsInGame]]){el('h3',{textContent:title},box);el('p',{textContent:cards.map(cardName).join(' · ')||'Empty'},box)}el('h3',{textContent:'Roles'},box);for(let q of state.players)el('p',{textContent:roleName(q.role)+': '+ROLE_TEXT[q.role]},box);showDialog('logDialog');box.parentElement.scrollTop=0};
let roleChoice=randRoles();
let chLocal={influx:false,hist:[]};
function challengeText(c){c=c||{};let a=[];if(c.influx)a.push('Influx of Patients');for(let k of COLORS)if((c.hist||[]).includes(k))a.push(DISEASES[k]);return a.join(' · ')}
function drawChallengeFields(box,opts,change,heading){box.replaceChildren();el('h4',{textContent:heading||'Challenges (optional)'},box);
 let it=el('div',{className:'chItem'},box),l=el('label',{className:'check'},it);
 let cb=el('input',{type:'checkbox',checked:!!opts.influx},l);l.append('Influx of Patients');cb.onchange=()=>{opts.influx=cb.checked;change()};el('div',{className:'chDesc',textContent:'Patients (cubes) head for hospitals. After your actions each turn, every hospital pulls the nearest cube of its disease one step closer. If a hospital city would get a 4th cube of that disease, it is overrun and those cubes flee to neighboring cities. You start with only 6 purification tokens available, because 2 more are locked away for each hospital until it is built. Building a hospital unlocks its 2 tokens, adding them to your supply, and removes any cubes of its disease from that city.'},it);
 el('div',{className:'chSub',textContent:'Historical diseases (each one you choose behaves differently)'},box);let row=el('div',{className:'chList'},box);
 for(let k of COLORS){let it=el('div',{className:'chItem'},row),li=el('label',{className:'check'},it);el('div',{className:'chDesc',textContent:HIST_TEXT[k].split(' — ').slice(1).join(' — ').replace(/^./,m=>m.toUpperCase())},it);let c=el('input',{type:'checkbox',checked:(opts.hist||[]).includes(k)},li);li.append(DISEASES[k]);c.onchange=()=>{opts.hist=COLORS.filter(x=>x===k?c.checked:(opts.hist||[]).includes(x));change()}}
 let rb=el('button',{type:'button',textContent:'Pick historical diseases at random',className:'chRandom'},box);rb.onclick=()=>{let n=1+Math.floor(Math.random()*4),pool=shuffled(COLORS).slice(0,n);opts.hist=COLORS.filter(k=>pool.includes(k));change();drawChallengeFields(box,opts,change,heading)}}
let rolesOpen=new Set(),seatsOpen=new Set();   // role lists the player has opened stay open until Next
function drawRoleFields(){drawLeaveOut();drawChallengeFields($('challengeBox'),chLocal,()=>{});let n=+$('playerCount').value,box=$('roleFields');box.replaceChildren();for(let i=0;i<n;i++)rolesOpen.add(i);   // every role list starts open
 for(let i=0;i<n;i++){let w=el('div',{className:'roleSeat roleBox'+(rolesOpen.has(i)?' picking':'')},box),top=el('div',{className:'roleTop'},w);el('span',{className:'roleWho',textContent:'Player '+(i+1)},top);pawnIcon(roleChoice[i],top,12);el('b',{textContent:roleName(roleChoice[i])},top);if(!rolesOpen.has(i)){let ch=el('button',{type:'button',className:'roleChange',textContent:'Change ▾'},top);ch.onclick=()=>{rolesOpen.add(i);drawRoleFields()}}field('Role for player '+(i+1),'role'+i,Object.entries(ROLES).filter(([k])=>roleList().includes(k)||k===roleChoice[i]),roleChoice[i],v=>{let j=roleChoice.indexOf(v);if(j>=0&&j!==i)roleChoice[j]=roleChoice[i];roleChoice[i]=v;drawRoleFields()},w);el('div',{className:'roleText',textContent:ROLE_TEXT[roleChoice[i]]||''},w)}}
function drawLeaveOut(){let box=$('leaveOut');if(!box)return;box.replaceChildren();let lo=leftOutRoles();el('summary',{textContent:'Leave out of random picks'+(lo.length?' ('+lo.length+')':'')},box);let row=el('div',{className:'chRow'},box);for(let k of roleList()){let li=el('label',{className:'check',title:ROLE_TEXT[k]||''},row),c=el('input',{type:'checkbox',checked:lo.includes(k)},li);li.append(ROLES[k]);c.onchange=()=>{let cur=leftOutRoles().filter(x=>x!==k);if(c.checked)cur.push(k);setLeftOut(cur);drawLeaveOut()}}el('div',{className:'chSub',textContent:'You can still pick a left-out role by hand. Ignored if fewer than 5 roles would remain.'},box)}
$('playerCount').onchange=drawRoleFields;
for(let id of ['playerCount','difficulty','fxSpeed'])buttonize($(id));
$('randomRoles').onclick=()=>{roleChoice=randRoles();drawRoleFields()};$('baseRoles').onchange=()=>{if($('baseRoles').checked&&roleChoice.some(r=>!BASE_ROLES.includes(r)))roleChoice=randRoles();drawRoleFields()};
$('newGame').onclick=async()=>{if(Net.active){notice('You are in an online room. Use the Game button to leave it or go back to the lobby.',true);$('onlineDialog').close();return}if(state.phase!=='setup'&&!await ask('Start a new game?\nExport a save first if you want to keep this one.'))return;try{let n=+$('playerCount').value;let seed=$('seed').value.trim()||newSeed();state=initial(seed,+$('difficulty').value,roleChoice.slice(0,n),{influx:chLocal.influx,hist:chLocal.hist.slice()});lastRoles=roleChoice.slice(0,n);roleChoice=randRoles();drawRoleFields();$('seed').value='';history=[];commands=[];resetFx();mode='';selectedCards=[];recompute();render();autosave();$('onlineDialog').close();notice('Choose starting cities.'+(challengeText(state.challenges)?' Challenges: '+challengeText(state.challenges)+'.':''))}catch(e){notice(e.message,true)}};
try{$('saveName').value=localStorage.getItem('iberia-save-name')||''}catch(e){}
$('saveButton').onclick=()=>{let nm=$('saveName').value.replace(/[\\\/:*?"<>|]+/g,'').trim().slice(0,60);try{localStorage.setItem('iberia-save-name',nm)}catch(e){}let u=URL.createObjectURL(new Blob([JSON.stringify(envelope(),null,2)],{type:'application/json'})),a=el('a',{href:u,download:(nm?nm+' - turn '+state.turn:'iberia-save-v09-turn'+state.turn)+'.json'});a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
function checkSave(o){requireRule(o&&o.app==='iberia-prototype'&&o.mapSignature===MAP_SIGNATURE,'Incompatible save or map');requireRule(/^0\.9\./.test(o.version||''),'This save is from v'+(o.version||'?')+'. Only v0.9 saves can be loaded; start a new game.');fixRails(o.state);invariant(o.state)}
function restore(o){requireRule(!Net.active,'You are in an online room. Leave it before loading a save.');checkSave(o);state=o.state;if(o.settings)applySettings(o.settings,true);commands=Array.isArray(o.commands)?o.commands:[];history=[];mode='';resetFx();selectedCards=[];recompute();render();autosave();$('onlineDialog').close();notice('Saved game restored.')}
$('loadButton').onclick=()=>$('loadFile').click();$('loadFile').onchange=async()=>{try{restore(JSON.parse(await $('loadFile').files[0].text()))}catch(e){notice('Load failed: '+e.message,true);$('onlineDialog').close()}$('loadFile').value=''};
$('resumeButton').onclick=()=>{try{let raw=localStorage.getItem(SAVE_KEY);requireRule(raw,'No automatic save found in this browser yet. Restore Last Game only works on the device and browser that played the game.');restore(JSON.parse(raw))}catch(e){notice(e.message,true)}};
{let base=/github\.io$/.test(location.hostname)?'':'https://autodax.github.io/iberia/';$('rulesLink').href=base+'docs/Iberia_rulebook.pdf';$('guideLink').href=base+'docs/Guide.pdf'}
function undoLocal(){if(busy||!history.length||state.status!=='playing')return null;let h=history.pop();state=h.state;commands.length=h.commands;mode='';selectedCards=[];resetFx();recompute();render();autosave();return h.label}
async function undo(){if(Net.active){let r=await Net.undo();notice(r.ok?'Undone: '+(r.label||'last action'):r.error,!r.ok);return}let l=undoLocal();if(l)notice('Undone: '+l)}
$('undo').onclick=undo;
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!document.querySelector('dialog[open]')&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')){e.preventDefault();undo()}});
$('assetButton').onclick=()=>$('assetFiles').click();$('assetFiles').onchange=()=>loadAssets([...$('assetFiles').files]);$('assetClear').onclick=()=>{loadAssets([]);$('assetStatus').textContent=REPO_STATUS};
$('showRegions').onchange=()=>{paint();saveSettings()};$('showNames').onchange=()=>{paint();saveSettings()};$('fxSpeed').addEventListener('change',saveSettings);try{applySettings(JSON.parse(localStorage.getItem(SET_KEY)||'null'))}catch(e){}window.addEventListener('resize',fitLayout);
$('sound').onchange=()=>setSound($('sound').checked);$('volume').oninput=()=>{sndPrefs.vol=+$('volume').value/100;if($('volumeVal'))$('volumeVal').textContent=Math.round(sndPrefs.vol*100)+'%';saveSound()};$('volume').addEventListener('change',saveSettings);$('volume').onchange=()=>playSound('cube');syncSoundUI();
/* ---------- online play (v0.10) ---------- */
// Everything network-related lives in net.js. This section connects it to the page: which seats are yours,
// the Online dialog (host, join, seats, people), and the hooks net.js uses to run commands on this page.
function safeStore(k){try{return window[k]}catch(e){return null}}
function netSum(){return hash(JSON.stringify({...state,fx:undefined})).toString(16)}
function startGameLocal(seed,difficulty,roles,challenges){state=initial(seed,difficulty,roles,challenges);history=[];commands=[];resetFx();mode='';selectedCards=[];recompute();render();autosave();notice('Choose starting cities.')}
// Online play uses the relay server when an address is set (src/ice.json, or the Relay box in the Online dialog),
// and otherwise falls back to direct browser-to-browser links, which many networks block.
const p2pTransport=peerJsTransport();let relayCache=null;
let linkRelay='';   // relay address that came with an invite link (used for this visit only)
function relayUrl(){if(linkRelay)return linkRelay;let l='';try{l=(localStorage.getItem('iberia-relay')||'').trim()}catch(e){}if(l==='direct')return '';return l||((typeof NET_ICE!=='undefined'&&NET_ICE.relay_url)||'').trim()}   // 'direct' (set by tests) skips the relay
function builtInRelay(){return((typeof NET_ICE!=='undefined'&&NET_ICE.relay_url)||'').trim()}
function pickTransport(){let u=relayUrl();if(!u)return p2pTransport;if(!relayCache||relayCache.u!==u)relayCache={u,t:wsTransport(u)};return relayCache.t}
const NetTransport={host:(c,f)=>pickTransport().host(c,f),join:c=>pickTransport().join(c),diagnose:()=>pickTransport().diagnose(),forgetIce:()=>p2pTransport.forgetIce()};
const Net=createNet({
  transport:NetTransport,
  version:{ui:UI_VERSION,engine:VERSION,map:MAP_SIGNATURE},
  storage:safeStore('localStorage'),tokenStore:safeStore('sessionStorage'),newSeed,
  hooks:{
    getState:()=>state,
    getCommands:()=>commands,
    rewindCheck:(idx,line)=>{let r=computeRewind(idx,line);return r.ok?{ok:true,label:r.label}:r},
    rewind:(idx,line)=>{let r=computeRewind(idx,line);if(!r.ok)return r;applyEnvelope({state:r.keep,commands:r.cmds});return {ok:true}},
    loadState:(s,cmds)=>{invariant(s);state=s;history=[];commands=Array.isArray(cmds)?cmds:[];mode='';selectedCards=[];resetFx();recompute();render()},
    apply:cmd=>{let n;try{n=transact(state,cmd)}catch(e){return {ok:false,error:e.needChoice?'Incomplete choices':e.message}}try{commit(cmd,n,true)}catch(e){console.error(e)}return {ok:true,sum:netSum()}},
    checksum:netSum,
    onHint:h=>{if(h&&h.ping){showMapPing(h.ping);return}if(h&&'pend' in h){if(h.pend&&mine(h.pend.seat))showRemoteNote(null);else showRemoteNote(h.pend);return}if(!h||!h.fx)return;if(h.fx.kind==='infection')skipInfFx=h.fx.city;else if(h.fx.kind==='epidemic')skipEpi=h.fx.city;else return;queueFx([h.fx]);setTimeout(()=>{if(skipInfFx===h.fx.city)skipInfFx=null;if(skipEpi===h.fx.city)skipEpi=null},120000)},   // the other player is choosing which purification token protects this city: show the card now
    onStart:g=>startGameLocal(g.seed,g.difficulty,g.roles,g.challenges),
    ask:q=>ask(q),
    choose:async s=>{ceFrom=s.edgeFrom||null;nursePick=!!s.nurse;try{return await choose(s.title,s.options,s.labels,s.noCancel,s.card)}finally{ceFrom=null;nursePick=false;paint()}},
    undo:undoLocal,undoLabel:()=>history.length?history[history.length-1].label:null
  }
});
function mine(seat){return !Net.active||Net.mine(seat)}
function inLobby(){return !!(Net.active&&Net.lobby&&Net.lobby.phase==='lobby')}
function askSeat(seat,q){return Net.active&&!mine(seat)?Net.askSeat(seat,q):ask(q)}
async function chooseSeat(seat,spec){if(!Net.active||mine(seat)){ceFrom=spec.edgeFrom||null;nursePick=!!spec.nurse;try{return await choose(spec.title,spec.options,spec.labels,spec.noCancel,spec.card)}finally{ceFrom=null;nursePick=false;paint()}}showRemoteNote({seat,text:spec.title});hintPend(spec.title,seat);try{return await Net.chooseSeat(seat,spec)}finally{showRemoteNote(null);hintPend(null,seat)}}
function seatTag(i){return Net.active&&mine(i)?' (you)':''}
function who(i){if(!Net.active)return '';let o=Net.owner(i);return o?o.name:(Net.name||'')}
function plabel(i){let w=who(i),r=roleName(state.players[i].role);return w?w+' · '+r:r}
function onlineHint(){let h=$('actionHint');if(inLobby()){h.textContent='Start the game from the Online dialog.';return}if(Net.active&&!Net.isHost&&state.status==='playing'&&state.players.every((_,i)=>!mine(i))){h.textContent='You are not controlling any player. Open Online and take a seat.';return}if(!Net.active||state.status!=='playing'||state.phase==='setup'||mine(state.active))return;let o=Net.owner(state.active);h.textContent='Waiting for '+plabel(state.active)+(o?' ('+o.name+')':'')+' to play.'}

const NAME_KEY='iberia-online-name';
let onlinePrev={phase:'',status:'',people:'',seats:'',active:false};
function showOnlineMsg(t,bad){let m=$('onMsg');m.textContent=t||'';m.className='detail'+(bad?' error':'')}
function roomLink(){let r=relayUrl(),extra=r&&r!==builtInRelay()?'&relay='+encodeURIComponent(r):'';return location.origin+location.pathname+'?room='+Net.code+extra}
function drawOnline(){
  let L=Net.lobby,active=Net.active;
  $('onlineStart').hidden=active;$('onlineRoom').hidden=!active;$('onSeatCount').replaceChildren();
  $('newButton').textContent=active?'Room '+Net.code:'Game';
  $('newButton').classList.toggle('live',active&&Net.status==='connected');
  if(!active){let sv=Net.savedHost();$('onResume').hidden=!sv;if(sv)$('onResumeText').textContent='You were hosting room '+sv.code+(sv.phase==='playing'?' with a game in progress':'')+'. Resume it and your guests can rejoin with the same code.';drawWizard();return}
  $('onStatus').textContent=Net.status==='connecting'?'Connecting…':Net.status==='reconnecting'?'Connection lost. Trying to reconnect…':Net.status==='closed'?(Net.error||'Disconnected.'):(Net.isHost?'You are the host. Keep this page open while you play.':'Connected to the host.');
  $('onStatus').className='detail'+(Net.status==='closed'||Net.status==='reconnecting'?' error':'');
  $('onCodeBig').textContent=Net.code;$('onShare').hidden=!Net.isHost;
  if(!L){drawWizard();return}
  let playing=L.phase==='playing',box=$('onSeats');box.replaceChildren();
  // settings: host, before the game starts
  let sb=$('onSettings');sb.replaceChildren();sb.hidden=!(Net.isHost&&!playing);
  if(!sb.hidden){
    let row=el('div',{className:'seatRow'},sb),row1=el('div',{className:'seatRow'},$('onSeatCount'));
    let l1=el('label',{textContent:'Number of players'},row1),g1=el('div',{className:'choiceGroup'},l1);for(let n=2;n<=5;n++){let b=el('button',{type:'button',className:'chip'+(n===L.settings.players?' on':''),textContent:n},g1);b.dataset.v=n;b.onclick=()=>Net.setSettings({players:n})}
    let l2=el('label',{textContent:'Epidemics'},row),g2=el('div',{className:'choiceGroup'},l2);for(let [v,t] of [[4,'Introductory (4 epidemic cards)'],[5,'Standard (5 epidemic cards)'],[6,'Heroic (6 epidemic cards)']]){let b=el('button',{type:'button',className:'chip'+(v===L.settings.difficulty?' on':''),textContent:t},g2);b.dataset.v=v;b.onclick=()=>Net.setSettings({difficulty:v})}
    let cbox=el('div',{className:'challengeBox'},sb),co={influx:!!(L.settings.challenges&&L.settings.challenges.influx),hist:(L.settings.challenges&&L.settings.challenges.hist||[]).slice()};drawChallengeFields(cbox,co,()=>Net.setSettings({challenges:{influx:co.influx,hist:co.hist.slice()}}),'Challenges (optional)');
  }
  box.classList.add('rolesGrid');
  L.seats.forEach((owner,i)=>{
    let role=playing&&state.players[i]?state.players[i].role:L.settings.roles[i],canPick=Net.isHost&&!playing,open=canPick;
    let r=el('div',{className:'onSeat roleBox'+(open?' picking':'')},box),top=el('div',{className:'roleTop'},r);
    el('span',{className:'roleWho',textContent:'Seat '+(i+1)},top);pawnIcon(role,top,12);el('b',{textContent:roleName(role)},top);
        if(open){let g=el('div',{className:'choiceGroup seatRoles'},r);for(let [v,t] of Object.entries(ROLES)){let b=el('button',{type:'button',className:'chip'+(v===role?' on':''),textContent:t},g);b.dataset.v=v;b.onclick=()=>{let roles=L.settings.roles.slice(),j=roles.indexOf(v);if(j>=0&&j!==i)roles[j]=roles[i];roles[i]=v;Net.setSettings({roles})}}}
    if(ROLE_TEXT[role])el('div',{className:'roleText',textContent:ROLE_TEXT[role]},r);
    let by=el('div',{className:'onBy'},r);el('span',{className:'onByLabel',textContent:'Played by'},by);
    if(Net.isHost){
      let g=el('div',{className:'choiceGroup'},by);
      for(let [id,name] of [['','Unassigned'],...L.people.map(p=>[p.id,p.name+(p.connected?'':' (away)')])]){let b=el('button',{type:'button',className:'chip'+((owner||'')===id?' on':''),textContent:name},g);b.onclick=()=>Net.assign(i,id||null)}
    }else{
      let o=L.people.find(p=>p.id===owner);
      if(owner===Net.myId){el('span',{textContent:'You'},by);el('button',{textContent:'Give up',onclick:()=>Net.release(i)},by)}
      else if(o&&!o.connected){el('span',{className:'detail',textContent:o.name+' (away)'},by);el('button',{textContent:'Take over',onclick:()=>Net.claim(i)},by)}
      else if(o)el('span',{textContent:o.name},by);
      else{el('span',{className:'detail',textContent:'Open'},by);el('button',{textContent:'Take this seat',onclick:()=>Net.claim(i)},by)}
    }
  });
  let pb=$('onPeople');pb.replaceChildren();
  for(let p of L.people){let r=el('div',{className:'onPerson'},pb);el('span',{className:'dot'+(p.connected?' on':''),title:p.connected?'Connected':'Away'},r);el('span',{textContent:p.name+(p.host?' (host)':'')+(p.id===Net.myId?' (you)':'')},r)}
  $('onStartGame').hidden=!(Net.isHost&&!playing);$('onBack').hidden=!(Net.isHost&&playing);
  $('onWait').hidden=!(!Net.isHost&&!playing);
  $('onUnclaimed').hidden=!(Net.isHost&&!playing&&L.seats.some(o=>o==null));
  drawWizard();
}
Net.onChange(()=>{
  let L=Net.lobby;
  // join and leave notices
  let key=L?L.people.map(p=>p.id+':'+p.name+':'+(p.connected?1:0)).join('|'):'';
  if(Net.active&&L&&onlinePrev.people&&key!==onlinePrev.people){
    let was=new Map(onlinePrev.people.split('|').filter(Boolean).map(x=>{let a=x.split(':');return [a[0],a]}));
    for(let p of L.people){let w=was.get(p.id);if(p.id===Net.myId)continue;if(!w)notice(p.name+' joined the room.');else if(w[2]==='1'&&!p.connected)notice(p.name+' lost connection.');else if(w[2]==='0'&&p.connected)notice(p.name+' is back.')}
    for(let [id,w] of was)if(!L.people.some(p=>p.id===id))notice(w[1]+' left the room.');
  }
  onlinePrev.people=key;
  if(Net.notice){notice(Net.notice,true);Net.notice=''}
  if(Net.status!==onlinePrev.status){
    if(Net.status==='reconnecting')notice('Connection to the host lost. Trying to reconnect…',true);
    else if(Net.status==='connected'&&onlinePrev.status==='reconnecting')notice('Reconnected.');
    else if(Net.status==='closed')notice(Net.error||'Disconnected from the room.',true);
    onlinePrev.status=Net.status;
  }
  // the game began: close the dialog for everyone who was waiting in the lobby
  let phase=L?L.phase:'';
  if(onlinePrev.phase==='lobby'&&phase==='playing'){$('onlineDialog').close();notice(Net.isHost?'Choose starting cities, then Begin game.':'The host is choosing starting cities.')}
  let wasActive=onlinePrev.active;onlinePrev.active=Net.active;
  if(phase!==onlinePrev.phase||wasActive!==Net.active){onlinePrev.phase=phase;recompute();render()}
  onlinePrev.phase=phase;
  // seats changed: redraw the board so the right player gets the controls
  if(typeof Video!=='undefined')Video.onLobby();
  let seatKey=L?L.seats.join(','):'';
  if(seatKey!==onlinePrev.seats){onlinePrev.seats=seatKey;if(Net.active&&phase==='playing'){recompute();render()}}
  drawOnline();
});
/* ---------- New game: a step-by-step wizard (numbered sections, like the start screen) ---------- */
let gameMode='local';   // kept for older code paths: 'local' or 'online'
let wiz={path:null,step:'how',joinedOnce:false};
const WSTEPS={local:['how','players','roles','diff'],host:['how','players','roles','diff'],join:['how','players','roles'],restore:['how','players']};
const WPATH={local:'This device only',host:'Host an online game',join:'Join an online game',restore:'Save or restore a game'};
function setMode(m){gameMode=m;if(m==='online'&&!['host','join'].includes(wiz.path)){wiz.path=Net.active&&!Net.isHost?'join':'host';wiz.step='players'}if(m==='local'&&wiz.path!=='local'){wiz.path='local';wiz.step='players'}drawWizard()}
function wizGo(step){wiz.step=step;drawWizard();let s=document.querySelector('#wiz .wsec[data-step="'+step+'"]');if(s)s.scrollIntoView({block:'nearest',behavior:'smooth'})}
// a role name in a summary: click (or hover) to read what the role does
function roleTag(role,parent){let t=el('button',{type:'button',className:'roleTag'},parent);pawnIcon(role,t,10);t.append(roleName(role));t.title=ROLE_TEXT[role]||'';t.onclick=e=>{e.stopPropagation();let sec=t.closest('.wsec'),pop=sec&&sec.querySelector('.rolePop');if(!pop)return;if(pop.dataset.role===role&&!pop.hidden){pop.hidden=true;return}pop.dataset.role=role;pop.replaceChildren();el('b',{textContent:roleName(role)+'. '},pop);pop.append(ROLE_TEXT[role]||'');pop.hidden=false};return t}
function wizSummary(step,box){let L=Net.lobby,path=wiz.path;
 if(step==='how'){box.textContent=WPATH[path]||'';return}
 if(step==='players'){if(path==='local')box.textContent=$('playerCount').value+' players';else if(path==='restore')box.textContent='';else if(Net.active&&L)box.textContent='Room '+Net.code+' · '+L.people.map(p=>p.name).join(', ');else box.textContent='';return}
 if(step==='roles'){let roles=path==='local'?roleChoice.slice(0,+$('playerCount').value):(L?(L.phase==='playing'?state.players.map(p=>p.role):L.settings.roles.slice(0,L.settings.players)):[]);box.replaceChildren();roles.forEach((r,i)=>{if(i)box.append(' ');roleTag(r,box)});return}
 if(step==='diff'){let d=path==='local'?+$('difficulty').value:(L?L.settings.difficulty:5),c=path==='local'?chLocal:(L&&L.settings.challenges)||{},names=[];if(c.influx)names.push('Influx of Patients');for(let k of c.hist||[])names.push({black:'Malaria',yellow:'Yellow fever',red:'Typhus',blue:'Cholera'}[k]||k);box.textContent=({4:'Introductory',5:'Standard',6:'Heroic'}[d]||'')+' · '+d+' epidemics'+(names.length?' · '+names.join(', '):' · no challenges')}}
function drawWizard(){let W=$('wiz');if(!W)return;
 if(Net.active){let p=Net.isHost?'host':'join';if(wiz.path!==p){wiz.path=p;wiz.step='players'}if(wiz.step==='how')wiz.step='players';if(p==='join'&&!wiz.joinedOnce){wiz.joinedOnce=true;wiz.step='roles'}}else wiz.joinedOnce=false;
 let path=wiz.path,steps=path?WSTEPS[path]:['how'],cur=Math.max(0,steps.indexOf(wiz.step)),L=Net.lobby,playing=!!(L&&L.phase==='playing');
 if(path&&!steps.includes(wiz.step))wiz.step=steps[cur=0];
 for(let b of W.querySelectorAll('.wpath'))b.classList.toggle('on',b.dataset.path===path);
 for(let s of W.querySelectorAll('.wsec')){let st=s.dataset.step,i=steps.indexOf(st);if(i<0){s.hidden=true;continue}s.hidden=false;
  s.classList.toggle('done',i<cur);s.classList.toggle('now',i===cur);s.classList.toggle('later',i>cur);s.querySelector('.wn').textContent=i+1;
  let t=s.querySelector('.wt');if(st==='how')t.textContent=i<cur?'How to play':'How do you want to play?';if(st==='players')t.textContent={local:'Players',host:'Invite your players',join:'Join the game',restore:'Save or restore'}[path]||'Players';if(st==='roles')t.textContent=path==='join'?'Your seat':path==='host'?'Seats and roles':'Roles';
  let sum=s.querySelector('.wsum');sum.replaceChildren();if(i<cur)wizSummary(st,sum);
  let pop=s.querySelector('.rolePop');if(!pop){pop=el('div',{className:'rolePop',hidden:true},s.querySelector('.wh').parentNode);s.querySelector('.wh').after(pop)}if(i>=cur)pop.hidden=true;
  // the host cannot go back to "how to play" while the room is open (leave the room for that)
  s.querySelector('.wchg').hidden=!(i<cur)||(st==='how'&&Net.active);
  s.querySelector('.wb').hidden=i!==cur}
 for(let e of W.querySelectorAll('.wpart'))e.hidden=!path||!e.dataset.path.split(' ').includes(path);
 // the final button: local start, or the host's start for everyone
 let last=steps[steps.length-1]===wiz.step;
 $('newGame').textContent=steps.length+1+'. Start game';$('newGame').disabled=!(path==='local'&&last);
 $('onStartGame').textContent=steps.length+1+'. Start game for everyone';$('onStartGame').hidden=!(path==='host'&&Net.active&&!playing);$('onStartGame').disabled=!last;
 W.querySelector('.inRoomBtns').hidden=!Net.active;
 syncChips()}
document.querySelectorAll('#wiz .wpath').forEach(b=>b.onclick=()=>{let p=b.dataset.path;wiz.path=p;wiz.step='players';if(p==='local'||p==='host'||p==='join')gameMode=p==='local'?'local':'online';try{localStorage.setItem('iberiaWizPath',p)}catch(e){}if(p==='local')drawRoleFields();drawWizard()});
document.querySelectorAll('#wiz .wchg').forEach(b=>b.onclick=()=>wizGo(b.closest('.wsec').dataset.step));
document.querySelectorAll('#wiz .wnext').forEach(b=>b.onclick=()=>{rolesOpen.clear();seatsOpen.clear();if(wiz.path==='local')drawRoleFields();if(Net.active)drawOnline();wizGo(b.dataset.to)});
$('newButton').onclick=()=>{$('onName').value=localStorage.getItem(NAME_KEY)||$('onName').value;loadRelayBox();showOnlineMsg('');drawRoleFields();
 if(!Net.active){let last=null;try{last=localStorage.getItem('iberiaWizPath')}catch(e){}if(last==='local'){wiz.path='local';wiz.step='diff'}else{wiz.path=null;wiz.step='how'}}
 drawOnline();drawWizard();showDialog('onlineDialog')};
function loadRelayBox(){try{$('onRelayUrl').value=localStorage.getItem('iberia-relay')||''}catch(e){}}
$('onRelaySave').onclick=()=>{try{let v=$('onRelayUrl').value.trim();if(v&&!/^(https?|wss?):\/\/[^\s]+$/i.test(v)){showOnlineMsg('That does not look like a web address. It should start with https://',true);return}if(v)localStorage.setItem('iberia-relay',v);else localStorage.removeItem('iberia-relay');relayCache=null;showOnlineMsg(v?'Relay address saved. Press "Test my connection" to check it.':'Using the built-in relay setting.')}catch(e){showOnlineMsg('Could not save settings in this browser.',true)}};
function describeConnectionTest(r){
  if(r.kind==='relay')return r.ok?'Good. The relay server is reachable, so online play should work on this network.':'Problem. Could not reach the relay server from this network. Check the relay address below, or try another network.';
  let counts=' (direct '+r.host+', internet address '+r.srflx+', relay '+r.relay+')';
  if(r.relay>0)return 'Good. This network can use a relay, so connections should work even on strict networks.'+counts;
  if(r.srflx>0)return 'Partly good. No relay server is set up, so players on phone data or strict networks may not be able to connect. See the README to set one up.'+counts;
  return 'Problem. This network is blocking the way browsers find each other, and no relay server is set up. See the README to set one up.'+counts;
}
$('onTest').onclick=async()=>{let b=$('onTest'),out=$('onTestResult');b.disabled=true;out.textContent='Testing. This takes up to 10 seconds…';try{out.textContent=describeConnectionTest(await NetTransport.diagnose())}catch(e){out.textContent='The test could not run in this browser: '+(e.message||e)}b.disabled=false};
function onlineName(){let n=$('onName').value.trim();try{localStorage.setItem(NAME_KEY,n)}catch(e){}return n}
async function onlineDo(btn,f){btn.disabled=true;showOnlineMsg('Connecting…');try{await f();showOnlineMsg('')}catch(e){showOnlineMsg(e.message||String(e),true)}btn.disabled=false;drawOnline()}
$('onHost').onclick=()=>onlineDo($('onHost'),async()=>{if(state.phase!=='setup'&&state.status==='playing'&&!await ask('Hosting starts a shared game from the lobby. The board on this page will be replaced when you start. Continue?'))throw Error('');await Net.host(onlineName())});
$('onHostSaved').onclick=()=>$('onSaveFile').click();
$('onSaveFile').onchange=()=>onlineDo($('onHostSaved'),async()=>{let f=$('onSaveFile').files[0];$('onSaveFile').value='';if(!f)throw Error('');let o;try{o=JSON.parse(await f.text())}catch(e){throw Error('That file is not a saved Iberia game')}checkSave(o);if(!await ask('Host this saved game (turn '+(o.state.turn??'?')+', '+o.state.players.length+' players) as a new room? The board on this page will be replaced.'))throw Error('');await Net.host(onlineName(),{state:o.state,commands:o.commands})});
$('onJoin').onclick=()=>onlineDo($('onJoin'),async()=>{await Net.join($('onCode').value,onlineName())});
$('onCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('onJoin').click()});
$('onResumeBtn').onclick=()=>onlineDo($('onResumeBtn'),async()=>{await Net.resumeHost(onlineName()||'Host')});
$('onName').addEventListener('change',()=>{let n=onlineName();if(Net.active)Net.rename(n)});
$('onCopy').onclick=async()=>{try{await navigator.clipboard.writeText(roomLink());showOnlineMsg('Link copied. Send it to the other players.')}catch(e){showOnlineMsg('Copy this link: '+roomLink())}};
$('onStartGame').onclick=()=>{let r=Net.start();if(!r.ok)showOnlineMsg(r.error,true)};
$('onBack').onclick=async()=>{if(await ask('Take everyone back to the lobby to start a new game? The current game ends.')){let r=Net.backToLobby();if(!r.ok)showOnlineMsg(r.error,true)}};
$('onLeave').onclick=async()=>{if(!await ask(Net.isHost?'Close this room for good? Everyone is disconnected and the room can NOT be resumed later. The board stays on this page as a one-screen game. (To pause instead, just close this window; you can use Resume hosting later.)':'Leave this room? The board stays on this page as a local game.'))return;Net.leave();$('onlineDialog').close();render();notice('You left the online room.')};
{let r=/[?&]relay=([^&]+)/.exec(location.search);if(r){try{let v=decodeURIComponent(r[1]).trim();if(/^(https?|wss?):\/\/[^\s]+$/i.test(v))linkRelay=v}catch(e){}}
 let m=/[?&]room=([A-Za-z0-9]+)/.exec(location.search);if(m){$('onCode').value=m[1].toUpperCase();setTimeout(()=>{if(!Net.active){$('onName').value=localStorage.getItem(NAME_KEY)||'';wiz.path='join';wiz.step='players';drawOnline();drawWizard();showDialog('onlineDialog')}},400)}}

recompute();render();loadRepoAssets();notice('Choose starting cities, then Begin game. Menu → New game sets players and roles.');

// Card size slider (Menu): scales the hover previews and the drawn-card popups; remembered on this device
{let K='iberia-card-size2',v=140;try{v=+localStorage.getItem(K)||140}catch(e){}
 let apply=x=>{x=Math.max(100,Math.min(300,x));document.documentElement.style.setProperty('--cs',String(x/100));let i=$('cardSize');if(i)i.value=x;let t=$('cardSizeVal');if(t)t.textContent=x+'%';return x};
 apply(v);$('cardSize').oninput=()=>{v=apply(+$('cardSize').value);try{localStorage.setItem(K,String(v))}catch(e){}}}

/* no hover tooltips: keep the text for screen readers (aria-label) but drop the title popups */
(function(){let strip=n=>{if(n.nodeType!==1)return;let list=n.matches('[title]')?[n,...n.querySelectorAll('[title]')]:[...n.querySelectorAll('[title]')];for(let e of list){let t=e.getAttribute('title');if(t&&!e.hasAttribute('aria-label'))e.setAttribute('aria-label',t);e.removeAttribute('title')}if(n.localName==='title'&&n.namespaceURI===NS)n.remove();else for(let t of [...n.querySelectorAll('svg title')])t.remove()};
strip(document.documentElement);new MutationObserver(ms=>{for(let m of ms){if(m.type==='attributes')strip(m.target);else m.addedNodes.forEach(strip)}}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['title']})})();

$('board').addEventListener('click',regionClickAway);

// Secret floating Animation Lab (tap Version pill in Settings 3 times, or press Shift+Alt+A)
(function(){
  let col='red',taps=0,tapTm=0;
  const pickCity=c=>(MAP.cities.find(x=>x.color===c)||MAP.cities[0]).id;
  const pickRegion=()=>{let c=C[pickCity(col)];return (c&&c.region_ids&&c.region_ids[0])||MAP.regions[0].id};
  const pickEdge=()=>{let c=C[pickCity(col)],nb=(MAP.connections||[]).find(e=>e[0]===c.id||e[1]===c.id);return nb?edgeKey(nb[0],nb[1]):edgeKey(MAP.cities[0].id,MAP.cities[1].id)};
  function openAnimLab(){
    let d=$('menu');if(d&&d.open)d.close();
    let old=$('animLab');if(old){old.hidden=false;return}
    let box=el('div',{id:'animLab'},document.body);
    let head=el('div',{className:'alHead'},box);
    el('span',{className:'alTitle',textContent:'Animation Lab'},head);
    let cls=el('button',{type:'button',className:'alClose',textContent:'×','aria-label':'Close Animation Lab'},head);
    cls.onclick=()=>box.remove();
    // Draggable header (mouse & touch)
    let dg=null;
    head.addEventListener('pointerdown',e=>{
      if(e.target===cls)return;
      let r=box.getBoundingClientRect();
      dg={dx:e.clientX-r.left,dy:e.clientY-r.top};
      box.style.right='auto';box.style.left=r.left+'px';box.style.top=r.top+'px';
      try{head.setPointerCapture(e.pointerId)}catch(_){}
      e.preventDefault();
    });
    head.addEventListener('pointermove',e=>{
      if(!dg)return;
      let nx=Math.max(4,Math.min(window.innerWidth-box.offsetWidth-4,e.clientX-dg.dx));
      let ny=Math.max(4,Math.min(window.innerHeight-44,e.clientY-dg.dy));
      box.style.left=nx+'px';box.style.top=ny+'px';
    });
    const endDg=()=>{dg=null};
    head.addEventListener('pointerup',endDg);head.addEventListener('pointercancel',endDg);

    let body=el('div',{className:'alBody'},box);
    let cols=el('div',{className:'alCols'},body),colBtns=[];
    for(let [k,lbl] of [['red','Red'],['blue','Blue'],['black','Black'],['yellow','Yellow']]){
      let b=el('button',{type:'button',className:'alCol'+(k===col?' on':'')},cols);
      el('i',{style:'background:'+DISEASE[k]},b);b.append(lbl);
      b.onclick=()=>{col=k;colBtns.forEach(([x,el2])=>el2.classList.toggle('on',x===col))};
      colBtns.push([k,b]);
    }
    const addSec=(title,items)=>{
      el('div',{className:'alSec',textContent:title},body);
      let g=el('div',{className:'alGrid'},body);
      for(let [lbl,fn] of items){
        let b=el('button',{type:'button',className:'alBtn',textContent:lbl},g);
        b.onclick=()=>{try{fn()}catch(e){console.warn('AnimLab:',e)}};
      }
    };
    addSec('Banners & Reveals',[
      ['Infection',()=>queueFx([{kind:'infection',city:pickCity(col),color:col,preview:true}])],
      ['Epidemic',()=>queueFx([{kind:'epidemic',city:pickCity(col),color:col,rate:RATE[Math.min(RATE.length-1,state.rateIndex+1)],rateIndex:Math.min(RATE.length-1,state.rateIndex+1),preview:true}])],
      ['Outbreak',()=>queueFx([{kind:'outbreak',city:pickCity(col),color:col,count:Math.min(8,(state.outbreaks||0)+1),preview:true}])],
      ['Chain Outbreak',()=>{let c1=pickCity(col),c2=(MAP.cities.find(x=>x.color===col&&x.id!==c1)||MAP.cities[1]).id;queueFx([{kind:'outbreak',city:c1,color:col,count:Math.min(8,(state.outbreaks||0)+1),chain:[c1,c2],chainTotal:2,chainIndex:1,preview:true}])}],
      ['Blocked (Water)',()=>queueFx([{kind:'infection',city:pickCity(col),color:col,blocked:[{how:'water',region:pickRegion(),n:1}],preview:true}])],
      ['Researched',()=>{microHide.add(col);fxDoneMicro.delete(col);queueFx([{kind:'research',color:col,preview:true}])}],
      ['Hospital Overrun',()=>queueFx([{kind:'overrun',city:pickCity(col),color:col,count:3,preview:true}])],
      ['Hand Limit',()=>queueFx([{kind:'handLimit',seat:state.active||0,count:8,limit:7,preview:true}])],
      ['Victory',()=>queueFx([{kind:'end',win:true,text:'All four diseases have been researched!',preview:true}])],
      ['Defeat',()=>queueFx([{kind:'end',win:false,text:'Too many outbreaks have occurred.',preview:true}])]
    ]);
    addSec('Board Flights & Tokens',[
      ['Railroad Build',()=>{let k=pickEdge(),[a]=k.split('|');startRailFlights([k],{[k]:a})}],
      ['Water Purify',()=>startWaterFlights([pickRegion()])],
      ['Water Flash',()=>{playSound('water');aquaFlash(pickRegion())}],
      ['Microscope Fly',()=>{playSound('research');microHide.add(col);flyMicro(col)}],
      ['Pawn Move',()=>{playSound('move');let i=state.active||0,p0=state.players[i],fc=(p0&&p0.city)||pickCity(col),nb=(MAP.connections||[]).find(e=>e[0]===fc||e[1]===fc),tc=nb?(nb[0]===fc?nb[1]:nb[0]):pickCity(col);startPawnFlights([{i,from:pawnPos(i,state),to:[C[tc].x,C[tc].y-4],fc,tc,how:'carriage'}])}],
      ['Pawn Bounce',()=>{playSound('turn');state.players.forEach((_,i)=>pawnPing(i,i*55))}],
      ['Hospital Bounce',()=>{if(state.hospitals[col]){playHospitalBuild();hospitalPing(col)}else{let c=pickCity(col);playHospitalBuild();let old=state.hospitals[col];state.hospitals[col]=c;paint();hospitalPing(col);setTimeout(()=>{if(state.hospitals[col]===c){state.hospitals[col]=old;paint()}},1050)}}],
      ['Map Ping',()=>{playSound('chime');showMapPing({kind:'city',id:pickCity(col),who:'Test'})}],
      ['Rate Marker',()=>{playSound('marker');markerAlert('rate',state.rateIndex||0)}],
      ['Outbreak Marker',()=>{playSound('marker');markerAlert('out',Math.min(8,state.outbreaks||0))}]
    ]);
  }
  let bi=$('buildInfo');
  if(bi){
    bi.style.cursor='pointer';
    bi.addEventListener('click',()=>{
      taps++;clearTimeout(tapTm);
      if(taps>=3){taps=0;openAnimLab()}
      else tapTm=setTimeout(()=>{taps=0},1400);
    });
  }
  document.addEventListener('keydown',e=>{
    if(e.shiftKey&&e.altKey&&e.code==='KeyA'){e.preventDefault();openAnimLab()}
  });
})();

