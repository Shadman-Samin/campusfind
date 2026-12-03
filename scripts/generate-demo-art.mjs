// Original, unbranded CampusFind demo artwork. Released under CC0; no credit required.
// Run from the project root: node scripts/generate-demo-art.mjs
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const defs = `<defs>
<linearGradient id="paper" x2=".8" y2="1"><stop stop-color="#f8faf6"/><stop offset="1" stop-color="#dde7df"/></linearGradient>
<linearGradient id="black" x2=".7" y2="1"><stop stop-color="#465359"/><stop offset=".5" stop-color="#263438"/><stop offset="1" stop-color="#172329"/></linearGradient>
<linearGradient id="white" x2=".8" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cbd4d0"/></linearGradient>
<linearGradient id="leather" x2=".7" y2="1"><stop stop-color="#a96739"/><stop offset=".55" stop-color="#83522f"/><stop offset="1" stop-color="#533622"/></linearGradient>
<linearGradient id="sage" x2=".8" y2="1"><stop stop-color="#a9b9a2"/><stop offset=".5" stop-color="#849d85"/><stop offset="1" stop-color="#5b7968"/></linearGradient>
<linearGradient id="steel" x2=".8" y2="1"><stop stop-color="#dce4e3"/><stop offset=".4" stop-color="#a4b4b5"/><stop offset=".55" stop-color="#e7ecea"/><stop offset="1" stop-color="#84999d"/></linearGradient>
<linearGradient id="brass" x2=".7" y2="1"><stop stop-color="#e2cf94"/><stop offset=".5" stop-color="#b69b55"/><stop offset="1" stop-color="#8c7338"/></linearGradient>
<filter id="shadow" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="16" stdDeviation="13" flood-color="#263e34" flood-opacity=".2"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="10"/></filter>
</defs>`;
const line = 'stroke="#31453e" stroke-width="2" stroke-linejoin="round"';
const stitched = 'fill="none" stroke="#d0b48b" stroke-width="2" stroke-dasharray="5 5"';
const wallet = back => `<g transform="translate(400 310) rotate(${back ? 9 : -8})" filter="url(#shadow)">
<rect x="-191" y="-113" width="382" height="236" rx="25" fill="#493323"/>
<rect x="-195" y="-123" width="380" height="236" rx="25" fill="url(#leather)" ${line}/>
<rect x="-181" y="-109" width="352" height="208" rx="18" ${stitched}/>
${back ? '<path d="M-153-113v217" fill="none" stroke="#68452e" stroke-width="5"/><path d="M148-90v166" fill="none" stroke="#bc8252" stroke-width="2"/>' : '<path d="M161-32h-65a30 30 0 0 0 0 60h65" fill="#68452d" stroke="#422d20" stroke-width="2"/><circle cx="115" cy="-2" r="10" fill="url(#brass)" stroke="#755d36" stroke-width="2"/>'}
</g>`;
const earbud = (x, y, white, flip = 1) => `<g transform="translate(${x} ${y}) scale(${flip} 1)"><path d="M-19-38c-32-3-44 17-37 38 4 13 14 18 28 19v45c0 18 25 18 25 0V9c27-19 17-46-16-47Z" fill="url(#${white ? 'white' : 'black'})" stroke="${white ? '#a7b8b6' : '#17252a'}" stroke-width="2"/><ellipse cx="-31" cy="-12" rx="11" ry="7" fill="${white ? '#3b4b51' : '#17252a'}"/><path d="M-13 49v12" stroke="${white ? '#b2c2bf' : '#5a6b6e'}" stroke-width="3" stroke-linecap="round"/></g>`;
const caseArt = (open, white = false) => `<g transform="translate(400 ${open ? 350 : 305}) rotate(-8)" filter="url(#shadow)">
${open ? '<rect x="-155" y="-160" width="310" height="150" rx="68" fill="url(#black)" stroke="#17252a" stroke-width="3"/><rect x="-137" y="-144" width="274" height="117" rx="52" fill="#1a272c" stroke="#4a5c60" stroke-width="2"/>' : ''}
<rect x="-170" y="-38" width="340" height="174" rx="76" fill="url(#black)" stroke="#17252a" stroke-width="3"/>
${open ? `<ellipse cx="0" cy="-20" rx="152" ry="47" fill="#17272b" stroke="#536267" stroke-width="2"/>${earbud(-67, -22, white)}${earbud(67, -22, white, -1)}` : '<path d="M-160-1c46 30 274 30 320 0" fill="none" stroke="#6c7c7d" stroke-width="2"/>'}
<path d="M-104 110c55 18 145 18 201 0" fill="none" stroke="#42555a" stroke-width="2"/>
<circle cx="0" cy="69" r="4" fill="#c5d9bc"/>
</g>`;
const key = (x, y, angle, material = 'steel', scale = 1) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})"><path d="M-31-47c-47 0-54 70-13 82v155l15 16 16-16v-16h-10v-17h13v-21h-13v-17h13V35c40-15 27-82-21-82Z" fill="url(#${material})" stroke="#7d8a80" stroke-width="2"/><circle cx="-31" cy="-18" r="13" fill="#e7eee7" stroke="#81938b" stroke-width="2"/><path d="M-35 39v132" stroke="#f4f4df" stroke-opacity=".65" stroke-width="3"/></g>`;
const keySet = angle => `<g transform="translate(400 255) rotate(${angle})" filter="url(#shadow)"><path d="M-6-8c-89-122-86-164-44-164 33 0 57 88 65 151" fill="none" stroke="#427e65" stroke-width="25"/><path d="M-6-8c-89-122-86-164-44-164 33 0 57 88 65 151" fill="none" stroke="#7da08a" stroke-width="2" stroke-dasharray="4 4"/><circle r="38" fill="none" stroke="#8b9b98" stroke-width="9"/><circle r="38" fill="none" stroke="#e4e9e2" stroke-width="3"/>${key(-16, 34, 28, 'brass')}${key(46, 39, -19, 'steel', .8)}</g>`;
const powerbank = light => `<g transform="translate(400 303) rotate(-18)" filter="url(#shadow)"><rect x="-120" y="-174" width="244" height="350" rx="30" fill="${light ? '#c8c5b3' : '#14262b'}"/><rect x="-128" y="-187" width="244" height="350" rx="30" fill="url(#${light ? 'white' : 'black'})" stroke="${light ? '#b9c4bc' : '#1a2f33'}" stroke-width="2"/><path d="M-103-159h197" stroke="${light ? '#d9ded5' : '#506362'}" stroke-width="2"/>${light ? '<rect x="-84" y="-183" width="61" height="16" rx="3" fill="#526268"/><rect x="15" y="-183" width="61" height="16" rx="3" fill="#526268"/>' : '<g fill="#8ebda9"><circle cx="-69" cy="115" r="4"/><circle cx="-47" cy="115" r="4"/><circle cx="-25" cy="115" r="4"/><circle cx="-3" cy="115" r="4"/></g>'}</g>`;
const artwork = {
  'wallet-front': wallet(false), 'wallet-back': wallet(true),
  'airpods-case': caseArt(true, true),
  'earbuds-and-case': caseArt(true) + `<g transform="translate(180 405) rotate(-25)" filter="url(#shadow)">${earbud(0, 0, false)}</g>`,
  'earbuds-case': caseArt(false),
  'keys-on-stone': keySet(-16), 'keys-on-ring': keySet(25),
  'anker-powercore': powerbank(false), 'light-powerbank': powerbank(true),
  'house-key': `<g transform="translate(390 230) rotate(-28) scale(1.5)" filter="url(#shadow)">${key(0, 0, 0)}<path d="M-67-53h71a10 10 0 0 1 10 10v62A12 12 0 0 1 2 31h-69A12 12 0 0 1-79 19v-60a12 12 0 0 1 12-12Z" fill="#b9473f" stroke="#873c36" stroke-width="2"/><rect x="-52" y="-33" width="41" height="16" rx="8" fill="#dfe9df"/></g>`,
  'bike-key': `<g transform="translate(382 248) rotate(22)" filter="url(#shadow)">${key(0, 35, 0)}<rect x="-74" y="-16" width="87" height="77" rx="20" fill="url(#black)"/><circle cx="-30" cy="-19" r="39" fill="none" stroke="url(#steel)" stroke-width="9"/><circle cx="83" cy="-55" r="54" fill="#3587a2" stroke="#2c6c7b" stroke-width="3"/><circle cx="58" cy="-68" r="9" fill="#e4ece5"/></g>`,
  'blank-badge': `<g transform="translate(400 323) rotate(8)" filter="url(#shadow)"><path d="M-36-104c-129-195-93-253-23-253s112 66 28 250" fill="none" stroke="#386e99" stroke-width="24"/><path d="M-36-104c-129-195-93-253-23-253s112 66 28 250" fill="none" stroke="#6a9ab4" stroke-width="2"/><rect x="-125" y="-115" width="250" height="188" rx="18" fill="#a4b7bf" stroke="#8099a2" stroke-width="3"/><rect x="-113" y="-101" width="226" height="160" rx="10" fill="url(#white)"/><rect x="-62" y="-119" width="46" height="18" rx="9" fill="#7a969f"/><rect x="-49" y="-147" width="21" height="35" rx="6" fill="url(#steel)"/><path d="M-98-76H98" stroke="#d6dfdb" stroke-width="3"/></g>`,
  'backpack': `<g transform="translate(400 293) rotate(-5)" filter="url(#shadow)"><path d="M-72-138v-48c0-39 62-39 62 0v39m36 0v-39c0-39 62-39 62 0v48" fill="none" stroke="#3f6354" stroke-width="16"/><path d="M-114-135c-69 26-62 193-32 239m254-239c69 26 62 193 32 239" fill="none" stroke="#557763" stroke-width="22"/><rect x="-137" y="-147" width="274" height="340" rx="51" fill="url(#sage)" stroke="#4d6a59" stroke-width="3"/><path d="M-113-109c35-37 195-37 225 0v108" fill="none" stroke="#4c6d5d" stroke-width="4"/><path d="M-104-110c35-29 179-29 207 0" fill="none" stroke="#c4d0b7" stroke-width="2" stroke-dasharray="4 5"/><rect x="-104" y="38" width="208" height="120" rx="18" fill="#78967c" stroke="#57765f" stroke-width="3"/><path d="M-89 62H89m-170 0v24" stroke="#3e6052" stroke-width="4"/><path d="m-14 101 7-5 7 5 7-5 7 5m-28 7 7-5 7 5 7-5 7 5" fill="none" stroke="#b95447" stroke-width="3"/><path d="M-128-78v239m256-239v239" stroke="#aec0a4" stroke-width="2" stroke-dasharray="4 5"/></g>`,
  'travel-wallet': `<g transform="translate(390 310) rotate(-11)" filter="url(#shadow)"><path d="M108-95c180-190 220-75 78 24-95 66 34 108 93 79" fill="none" stroke="#495f5e" stroke-width="5"/><rect x="-172" y="-116" width="344" height="238" rx="19" fill="#455657" stroke="#334645" stroke-width="3"/><path d="M-157-96h314v117h-314Z" fill="#637373" stroke="#7b8d88" stroke-width="2"/><path d="M-147-78h290m-275 0v24" stroke="#c1cbc0" stroke-width="3"/><rect x="-149" y="42" width="299" height="60" rx="9" fill="#4d6060"/><rect x="-160" y="-103" width="320" height="212" rx="13" fill="none" stroke="#92a29b" stroke-width="2" stroke-dasharray="4 5"/></g>`,
  'casio-f91w': `<g transform="translate(400 300) rotate(-15)" filter="url(#shadow)"><path d="M-54-244h108l14 140v202L54 244H-54L-68 98v-202Z" fill="url(#black)" stroke="#1d3034" stroke-width="3"/><path d="M-43-211h86m-89 20h92m-95 20h98m-101 20h104" stroke="#586568" stroke-width="3"/><g fill="#14242b"><ellipse cy="165" rx="10" ry="5"/><ellipse cy="193" rx="10" ry="5"/><ellipse cy="221" rx="10" ry="5"/></g><rect x="-103" y="-113" width="206" height="226" rx="30" fill="#26353b" stroke="#0e252c" stroke-width="3"/><rect x="-86" y="-93" width="172" height="186" rx="19" fill="#1b2b33" stroke="#6194a0" stroke-width="4"/><path d="M-67-59h134" stroke="#a2b6ac" stroke-width="3"/><rect x="-70" y="-32" width="140" height="76" rx="6" fill="#a2b0a0"/><text x="0" y="22" text-anchor="middle" font-family="monospace" font-size="40" fill="#263e35">10:28</text><path d="M-54 67h108" stroke="#a5b7b2" stroke-width="3"/><path d="M-103-57h-10v36h10m206 44h11v34h-11" fill="#a5b4b2"/></g>`,
};
for (const [name, item] of Object.entries(artwork)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 800 600">${defs}<rect width="800" height="600" fill="${name === 'light-powerbank' ? '#9bb2a3' : 'url(#paper)'}"/><ellipse cx="410" cy="486" rx="232" ry="30" fill="#8caa99" opacity=".2" filter="url(#soft)"/>${item}</svg>`;
  await writeFile(new URL(`../src/db/photos/${name}.jpg`, import.meta.url), await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer());
}
console.log(`Generated ${Object.keys(artwork).length} original demo illustrations.`);
