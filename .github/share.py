"""ينشئ صفحات المشاركة وصورها لكل خبر، بنفس قالب ogPage في index.html. يُشغَّل يدويًا بعد إضافة خبر خارج لوحة النشر."""
import html, json, os, re
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
WEB = 'https://alaqelteam.com/'
os.makedirs('n', exist_ok=True)
d = json.loads(re.search(r'id="data">(.*?)</script>', open('index.html', encoding='utf-8').read(), re.S)[1])
for p in d['posts']:
    e = lambda t: html.escape(t, quote=True)
    src, img = (p.get('imgs') or [''])[0], 'og.jpg'
    if src.startswith('images/'):
        img = 'n/' + os.path.basename(src).rsplit('.', 1)[0] + '.jpg'
        if not os.path.exists(img):
            i = Image.open(src).convert('RGB'); k = max(1200 / i.width, 630 / i.height)
            i = i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS)
            x, y = (i.width - 1200) // 2, int((i.height - 630) * .1)
            i.crop((x, y, x + 1200, y + 630)).save(img, quality=82)
    b = ' '.join((p.get('body') or '').split())
    if len(b) > 160: b = re.sub(r' [^ ]*$', '', b[:160]) + '…'
    u, t, go = f"{WEB}n/{p['id']}.html", e(p['title']), f"../#post-{p['id']}"
    open(f"n/{p['id']}.html", 'w', encoding='utf-8').write(f'''<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{t}</title><meta name="description" content="{e(b)}"><meta property="og:type" content="article"><meta property="og:site_name" content="فريق شباب العاقل"><meta property="og:title" content="{t}"><meta property="og:description" content="{e(b)}"><meta property="og:url" content="{u}"><meta property="og:image" content="{WEB}{img}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><script>location.replace('{go}')</script></head><body><h1>{t}</h1><p><a href="{go}">اقرأ الخبر</a></p></body></html>\n''')
