"""يرسل تنبيه OneSignal عن الخبر المنشور بعد أن يظهر في الموقع."""
import json, os, re, sys, time, urllib.error, urllib.request, uuid

SITE = os.environ.get('SITE', 'https://alaqelteam.com/')
API = os.environ.get('API', 'https://api.onesignal.com/notifications?c=push')
APP = '3ba4e9bd-b2be-4068-b4e7-636d82d52c2c'
WAIT = float(os.environ.get('WAIT', 15))
SEGMENTS = ['Total Subscriptions', 'Total Users', 'Subscribed Users']  # الاسم يختلف حسب عمر الحساب


def data(html):
    return json.loads(re.search(r'id="data">(.*?)</script>', html, re.S)[1])


def find(d, kind, i):
    return next((x for x in d.get(kind, []) if x.get('id') == i), None)


def short(t, n=140):
    t = ' '.join((t or '').split())
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0] + '…'


def message(kind, x):
    """العنوان، النص، الصفحة"""
    if kind == 'posts':
        return x['title'], short(x.get('body')) or 'اضغط لقراءة الخبر', 'post-' + x['id']
    if kind == 'events':
        when = '/'.join(str(int(n)) for n in reversed(x['date'].split('-')))
        return x['title'], '، '.join(filter(None, ['الموعد ' + when, x.get('time') and 'الساعة ' + x['time'], x.get('place')])), 'events'
    if kind == 'condol':
        return 'إنا لله وإنا إليه راجعون', short('انتقل إلى رحمة الله: ' + x['title'] + ('. الصلاة والدفن: ' + x['burial'] if x.get('burial') else '')), 'condolences'
    if kind == 'ads':
        return x['title'], short(x.get('body')) or 'إعلان من فريق شباب العاقل', 'home'


def call(url, body=None, key=None):
    h = {'User-Agent': 'alaqel-notify', 'Content-Type': 'application/json'}
    if key:
        h['Authorization'] = 'Key ' + key
    q = urllib.request.Request(url, json.dumps(body).encode() if body else None, h)
    try:
        with urllib.request.urlopen(q, timeout=30) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors='replace')
    except OSError as e:
        return 0, str(e)


def main():
    m = re.search(r'^Notify: (posts|events|condol|ads)/([\w-]+)\s*$', os.environ['MESSAGE'], re.M)
    if not m:
        return print('لا تنبيه مطلوب')
    key = os.environ.get('ONESIGNAL_KEY', '').strip()
    if not key:
        sys.exit('::error::المفتاح ONESIGNAL_KEY غير مضاف في إعدادات GitHub')
    kind, i = m.groups()
    x = find(data(open('index.html', encoding='utf-8').read()), kind, i)
    if not x:
        sys.exit('::error::الخبر غير موجود')
    for _ in range(60):  # حتى يظهر الخبر للزوار، كي لا يفتح التنبيه صفحة ناقصة
        code, html = call(SITE + '?t=' + str(time.time()))
        try:
            if code == 200 and find(data(html), kind, i) == x:
                break
        except (TypeError, ValueError):
            pass
        time.sleep(WAIT)
    else:
        sys.exit('::error::لم يظهر الخبر في الموقع، فلم يُرسل التنبيه')
    title, text, page = message(kind, x)
    body = {'app_id': APP, 'headings': {'en': title}, 'contents': {'en': text}, 'url': SITE + '#' + page}
    img = next((s for s in x.get('imgs') or [] if s.startswith('images/')), None)
    if img:
        body['chrome_web_image'] = SITE + img
    off = {'posts': 'off_news', 'ads': 'off_news', 'events': 'off_events', 'condol': 'off_condol'}[kind]
    # الأول يستثني من أوقف هذا النوع، والبقية احتياط إن رفضت الخدمة الطلب نفسه
    for s in [None, *SEGMENTS]:
        # المفتاح الثابت يمنع وصول التنبيه مرتين عند إعادة المحاولة
        to = {'included_segments': [s]} if s else {'filters': [{'field': 'tag', 'key': off, 'relation': 'not_exists'}]}
        b = {**body, **to, 'idempotency_key': str(uuid.uuid5(uuid.NAMESPACE_URL, os.environ['SHA'] + (s or off)))}
        for n in range(3):
            code, out = call(API, b, key)
            if code and code != 429 and code < 500:
                break
            time.sleep(WAIT)
        else:
            sys.exit(f'::error::تعذّر الوصول إلى OneSignal ({code})')
        if code == 401 or (s and code == 403):
            sys.exit('::error::مفتاح OneSignal غير صحيح')
        if code == 200 and json.loads(out).get('id'):
            return print('أُرسل التنبيه')
        print(s, code, out[:300])
        if not s and code == 200:
            break  # قُبل الطلب ولا أحد يريد هذا النوع
    sys.exit('::error::لم يُرسل التنبيه. قد لا يوجد مشتركون بعد')


if __name__ == '__main__':
    main()
