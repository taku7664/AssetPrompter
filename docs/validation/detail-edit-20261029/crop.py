"""사용자가 승인한 검증용 단순 자르기. 원본 픽셀을 재생성하거나 확대하지 않는다."""
from pathlib import Path
from PIL import Image
import hashlib
import json

source = Path('old/temp/helper/costume-props/cowgirl-samurai-20260927/source/reference-01.png')
folder = Path(__file__).parent
box = (1400, 820, 1600, 1250)
original = Image.open(source)
detail = original.crop(box)
output = folder / 'sleeve-detail.png'
detail.save(output)
assert Image.open(output).tobytes() == original.crop(box).tobytes()
(folder / 'crop.json').write_text(json.dumps({
    'source': source.as_posix(),
    'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    'boxXYXY': box, 'sourceSize': original.size,
    'result': output.name, 'resultSize': detail.size,
    'resultSha256': hashlib.sha256(output.read_bytes()).hexdigest(),
    'pixelEquality': True, 'resized': False,
    'authorization': '검증용이면 ㅇㅋ',
}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
