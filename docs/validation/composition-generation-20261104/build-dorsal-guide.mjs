import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('./',import.meta.url);
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="700" height="1000" viewBox="0 0 700 1000">
<defs><linearGradient id="gray"><stop stop-color="#999"/><stop offset=".5" stop-color="#ddd"/><stop offset="1" stop-color="#888"/></linearGradient></defs>
<rect width="700" height="1000" fill="#fafafa"/>
<g transform="translate(240 245) rotate(-26)" stroke="#555" stroke-width="2" stroke-linejoin="round">
<!-- A single rigid local axis connects the pommel, grip and body. -->
<path d="M-17 25 L17 25 L17 610 L0 650 L-17 610 Z" fill="#ccc"/>
<path d="M0 26 L0 640" fill="none" stroke="#aaa"/>
<rect x="-15" y="-155" width="30" height="180" rx="7" fill="url(#gray)"/>
<circle cx="0" cy="-166" r="22" fill="url(#gray)"/>
<rect x="-100" y="20" width="200" height="16" rx="4" fill="url(#gray)"/>
<!-- Dorsal hand: wrist enters above, curled digits occlude the grip. -->
<path d="M-39 -290 L20 -290 L25 -137 L38 -110 L31 -58 L-25 -47 L-48 -91 Z" fill="url(#gray)"/>
<path d="M-45 -99 Q-50 -115 -36 -121 Q-20 -126 -13 -109 L-8 -57 Q-10 -39 -24 -40 Q-37 -41 -39 -57 Z" fill="url(#gray)"/>
<path d="M-19 -104 Q-20 -121 -5 -120 Q10 -118 12 -100 L13 -50 Q12 -33 -1 -34 Q-14 -35 -14 -52 Z" fill="url(#gray)"/>
<path d="M7 -99 Q8 -115 22 -111 Q34 -108 35 -91 L33 -47 Q31 -33 19 -36 Q8 -39 10 -54 Z" fill="url(#gray)"/>
<path d="M31 -89 Q33 -100 44 -94 Q52 -89 50 -76 L44 -44 Q41 -33 31 -38 Q24 -43 29 -57 Z" fill="url(#gray)"/>
<path d="M29 -129 Q48 -124 55 -107 L56 -76 Q54 -66 44 -70 L38 -94 L25 -103" fill="url(#gray)"/>
</g></svg>`;
await writeFile(new URL('grip-dorsal-diagnostic.svg',root),svg);
await sharp(Buffer.from(svg)).png().toFile(fileURLToPath(new URL('grip-dorsal-diagnostic.png',root)));
console.log('Diagnostic diagram only: hand geometry authored manually; rigid prop axis shared by construction');
