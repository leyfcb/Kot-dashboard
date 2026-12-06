# Contrôle complémentaire 0.6.0 : écrans non couverts par les tests ciblés (S2).
# Usage : python3 dev/test_screens.py <dossier_du_site> <dossier_captures>
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

SITE, SHOTS = sys.argv[1], sys.argv[2]
os.makedirs(SHOTS, exist_ok=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass


srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_port}/'

GEO = {'results': [{'name': 'Bruxelles', 'admin1': 'Bruxelles-Capitale', 'country': 'Belgique', 'latitude': 50.85, 'longitude': 4.35}]}
DAYS = [f'2026-12-0{d}' for d in range(4, 9)]
FORECAST = {'current': {'temperature_2m': 4.2, 'apparent_temperature': 1.1, 'weather_code': 61, 'is_day': 1, 'wind_speed_10m': 18},
            'daily': {'time': DAYS, 'weather_code': [61, 3, 0, 71, 2], 'temperature_2m_max': [6, 7, 5, 2, 4],
                      'temperature_2m_min': [2, 1, -1, -3, 0], 'precipitation_probability_max': [80, 20, 5, 60, 30]}}


def mock(route):
    url = route.request.url
    body = GEO if 'geocoding' in url else FORECAST
    route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(body))


total, failed, errors = 0, [], []


def check(name, ok, info=''):
    global total
    total += 1
    if not ok:
        failed.append(f'{name} -> {info}')


# Contraste réel (couleur calculée de l'élément sur le premier fond opaque parmi ses parents).
CONTRAST = """sel => { const el = document.querySelector(sel); if (!el) return null;
  const rgb = s => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = c => { const [r,g,b] = c.slice(0,3).map(v => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); }); return .2126*r+.7152*g+.0722*b; };
  let n = el, back = null;
  while (n) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] === 1) { back = c; break; } n = n.parentElement; }
  back = back || [255,255,255];
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(back);
  return { ratio: Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100, color: getComputedStyle(el).color, back: back.join(',') }; }"""


def ready(p):
    p.wait_for_function("JSON.parse(localStorage.getItem('kot.launcher')||'{}').lastGood==='0.16.0' && !JSON.parse(localStorage.getItem('kot.launcher')).attempt", timeout=20000)
    p.wait_for_selector('.bar')
    p.wait_for_timeout(500)


def go(p, h, sel):
    p.evaluate(f"location.hash='{h}'")
    p.wait_for_selector(sel)
    p.wait_for_timeout(350)


def pick(p, theme):
    go(p, '#/reglages/apparence', f'[data-theme-id="{theme}"]')
    p.click(f'[data-theme-id="{theme}"]')
    p.wait_for_timeout(500)


def open_clock(p):
    go(p, '#/accueil', '.board .widget')
    p.click('.bar-modes')
    p.wait_for_selector('.modal')
    p.locator('.modal button.row', has_text='Horloge').click()
    p.wait_for_selector('.mode .mode-weather .icon', timeout=10000)
    p.wait_for_timeout(2300)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width, height, way in ((1024, 748, 'paysage'), (768, 1004, 'portrait')):
        context = browser.new_context(viewport={'width': width, 'height': height}, locale='fr-BE', bypass_csp=True)
        context.route('https://*.open-meteo.com/**', mock)
        p = context.new_page()
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.goto(BASE)
        ready(p)
        go(p, '#/reglages/meteo', 'input[type=search]')
        p.fill('input[type=search]', 'Bruxelles')
        p.get_by_role('button', name='Chercher').click()
        p.get_by_role('button', name='Choisir Bruxelles', exact=False).click()
        p.wait_for_timeout(1500)
        for theme in ('bento', 'soleil', 'nuit', 'jour'):
            pick(p, theme)
            p.wait_for_timeout(3500)
            tag = f'{theme}-{way}'
            go(p, '#/accueil', '.board .widget')
            p.click('.bar-modes')
            p.wait_for_selector('.modal')
            p.wait_for_timeout(250)
            p.screenshot(path=f'{SHOTS}/{tag}-menu-modes.png')
            p.locator('.modal button.row', has_text='Horloge').click()
            p.wait_for_selector('.mode .mode-weather .icon', timeout=10000)
            p.wait_for_timeout(2300)
            p.screenshot(path=f'{SHOTS}/{tag}-horloge-noir.png')
            for sel, minimum in (('.mode-time', 4.5), ('.mode-date', 4.5), ('.mode-weather .icon', 3), ('.mode-temp', 4.5)):
                c = p.evaluate(CONTRAST, sel)
                check(f'{tag} horloge fond noir {sel}', c and c['ratio'] >= minimum, c)
            p.mouse.click(width / 2, height / 2)
            p.wait_for_selector('.mode', state='detached')
            if theme not in ('bento', 'soleil'):
                continue
            # Fond « couleur du thème ».
            go(p, '#/reglages/veille', '.page-head')
            p.select_option('select[aria-label="Fond"]', 'theme')
            p.wait_for_timeout(400)
            p.screenshot(path=f'{SHOTS}/{tag}-reglages-veille.png', full_page=True)
            open_clock(p)
            p.screenshot(path=f'{SHOTS}/{tag}-horloge-theme.png')
            for sel, minimum in (('.mode-time', 4.5), ('.mode-weather .icon', 3), ('.mode-temp', 4.5)):
                c = p.evaluate(CONTRAST, sel)
                check(f'{tag} horloge fond thème {sel}', c and c['ratio'] >= minimum, c)
            p.mouse.click(width / 2, height / 2)
            p.wait_for_selector('.mode', state='detached')
            go(p, '#/reglages/veille', '.page-head')
            p.select_option('select[aria-label="Fond"]', 'black')
            p.wait_for_timeout(300)
            # Personnalisation, fenêtre de note et pages restantes.
            go(p, '#/accueil', '.board .widget')
            p.get_by_role('button', name='Personnaliser').click()
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{tag}-personnaliser.png', full_page=True)
            p.reload()
            ready(p)
            p.click('.bar-add')
            p.wait_for_selector('.modal')
            p.wait_for_timeout(250)
            p.screenshot(path=f'{SHOTS}/{tag}-note.png')
            p.keyboard.press('Escape')
            p.reload()
            ready(p)
            for path in ('agenda', 'rubriques', 'blocus', 'notes', 'reglages/donnees', 'reglages/instantanes', 'reglages/rubriques',
                         'reglages/historique', 'reglages/version', 'reglages/meteo', 'reglages/confidentialite', 'reglages/graphiques', 'reglages/apparence'):
                go(p, f'#/{path}', '.page-head')
                p.screenshot(path=f'{SHOTS}/{tag}-{path.replace("/", "-")}.png', full_page=True)
                check(f'{tag} {path} sans défilement horizontal', p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        # Couleur de l'icône sur fond noir : couleur choisie respectée, thème Nuit inchangé, personnalisation en Nuit.
        icon_color = "getComputedStyle(document.querySelector('.mode-weather .icon')).color"
        pick(p, 'bento'); p.click('[data-accent="vert"]'); p.wait_for_timeout(400)
        open_clock(p)
        check(f'{way} Bento + couleur Vert : icône verte', p.evaluate(icon_color) == 'rgb(74, 222, 154)', p.evaluate(icon_color))
        p.mouse.click(width / 2, height / 2); p.wait_for_selector('.mode', state='detached')
        pick(p, 'bento'); p.click('[data-accent="theme"]'); p.wait_for_timeout(400)
        open_clock(p)
        check(f'{way} Bento : icône orange du thème', p.evaluate(icon_color) == 'rgb(240, 80, 45)', p.evaluate(icon_color))
        p.screenshot(path=f'{SHOTS}/corrige-{way}-horloge-noir.png')
        p.mouse.click(width / 2, height / 2); p.wait_for_selector('.mode', state='detached')
        pick(p, 'nuit'); open_clock(p)
        check(f'{way} Nuit : icône inchangée', p.evaluate(icon_color) == 'rgb(139, 154, 255)', p.evaluate(icon_color))
        p.mouse.click(width / 2, height / 2); p.wait_for_selector('.mode', state='detached')
        go(p, '#/accueil', '.board .widget'); p.get_by_role('button', name='Personnaliser').click(); p.wait_for_timeout(500)
        p.screenshot(path=f'{SHOTS}/nuit-{way}-personnaliser.png', full_page=True)
        context.close()
    browser.close()

check('aucune erreur console', not errors, errors[:5])
for line in failed:
    print('ECHEC', line)
print(f'{total - len(failed)}/{total} vérifications réussies')
