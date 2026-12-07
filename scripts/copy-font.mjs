// Pretendard(OFL)를 npm 패키지에서 public/fonts로 복사한다. 바이너리를 저장소에 넣지 않기 위함.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
const src = 'node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2';
const dst = 'public/fonts/PretendardVariable.woff2';
if (!existsSync(src)) throw new Error(`font not found: ${src}`);
mkdirSync('public/fonts', { recursive: true });
copyFileSync(src, dst);
console.log(`copied ${dst}`);
