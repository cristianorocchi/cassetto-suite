"""The mascots in a real browser: they come in, stand on the interface, can be dragged, poked and thrown, and
Settings › Mascots changes them. The engine itself is tested without a browser in tests/mascots.test.mjs.

Needs Playwright and Chrome (or Playwright's Chromium); skipped otherwise.
"""
# ruff: noqa: F811 - the fixtures imported from test_suite_e2e are what pytest passes in as the tests' arguments
from __future__ import annotations

import json

import pytest

pytest.importorskip("playwright.sync_api")
from test_suite_e2e import browser, frame, open_shell, server, shot  # noqa: E402,F401 - the same browser and server

THREE = {"on": True, "chatty": "normal", "night": False, "tips": True, "list": [
    {"id": "a", "variant": "passetto", "name": "Passetto", "skin": {"body": "palette2"}},
    {"id": "b", "variant": "micio", "name": "Gatto", "skin": {"body": "night", "eye": "gold", "hat": "crown"}},
    {"id": "c", "variant": "molla", "name": "Molla", "skin": {"body": "mint"}},
]}


def with_mascots(browser, srv, settings):
    page, errors = open_shell(browser, "about:blank")
    page.add_init_script(f"localStorage.setItem('cassetto:mascots', {json.dumps(json.dumps(settings))})")
    page.goto(srv.url)
    return page, errors


def mascot(page, mid):
    return page.evaluate(f"""(() => {{ const m = window.CassettoMascots.world.mascots.find((x) => x.id === {json.dumps(mid)});
        return m && {{ x: m.x, y: m.y, hh: m.hh, state: m.state, expr: m.expr, anger: m.anger }}; }})()""")


def test_mascots_come_in_and_can_be_dragged_poked_and_changed(server, browser, home):
    core, srv = server()
    core.create_project(home / "projects" / "mascots", "Mascots")
    page, errors = with_mascots(browser, srv, THREE)
    frame(page, "plastico")
    # one at a time, from the top: all three are on screen within a few seconds, standing on something
    page.wait_for_function("document.querySelectorAll('#mascots .mascot').length === 3", timeout=10000)
    page.wait_for_function("window.CassettoMascots.world.mascots.every((m) => !['fall', 'jump'].includes(m.state))", timeout=10000)
    shot(page, "mascots-01-in")
    # reading the edges of the interface is quick
    assert page.evaluate("window.CassettoMascots.rescan()") < 60

    # dragged: it follows the pointer; let go, it falls and lands again
    page.evaluate("window.CassettoMascots.world.mascots.forEach((m) => { m.state = 'idle'; m.timer = 60; })")
    a = mascot(page, "a")
    page.mouse.move(a["x"], a["y"] - a["hh"] / 2)
    page.mouse.down()
    page.mouse.move(a["x"] + 30, a["y"] - 120, steps=6)
    page.mouse.move(600, 300, steps=6)
    assert mascot(page, "a")["state"] == "drag"
    page.mouse.up()
    page.wait_for_function("(() => { const m = window.CassettoMascots.world.mascots.find((x) => x.id === 'a'); return !['drag', 'fall', 'jump'].includes(m.state); })()", timeout=6000)

    # poked again and again: angry
    for _ in range(4):
        b = mascot(page, "b")
        page.mouse.click(b["x"], b["y"] - b["hh"] / 2)
        page.wait_for_timeout(120)
    assert mascot(page, "b")["anger"] > 0.5
    page.wait_for_selector("#mascots .mascot-bubble:not([hidden])")

    # Settings › Mascots: one row each; one more, then off
    page.click("#btn-settings")
    page.click(".set-tab[data-pane=mascots]")
    assert page.locator(".mascot-row").count() == 3
    assert page.input_value(".mascot-row >> nth=1 >> .mascot-name") == "Gatto"
    shot(page, "mascots-02-settings")
    page.click(".mascot-tools >> text=Add one")
    assert page.locator(".mascot-row").count() == 4
    saved = json.loads(page.evaluate("localStorage.getItem('cassetto:mascots')"))
    assert len(saved["list"]) == 4 and {it["variant"] for it in saved["list"]} >= {"passetto", "micio", "molla"}
    page.click("text=Show the mascots")
    assert page.evaluate("document.querySelector('#mascots').hidden") is True
    assert not [e for e in errors if "mascot" in e.lower() or "pageerror" in e.lower()], errors


def test_bad_saved_settings_are_read_as_far_as_they_go(server, browser, home):
    core, srv = server()
    core.create_project(home / "projects" / "mascots", "Mascots")
    page, errors = with_mascots(browser, srv, {"on": True, "list": [{"variant": "dragon"}, {"variant": "bruco", "skin": {"hat": "tophat"}}]})
    page.wait_for_function("document.querySelectorAll('#mascots .mascot').length === 1", timeout=10000)
    assert page.evaluate("window.CassettoMascots.settings.list.map((x) => [x.variant, x.skin.hat])") == [["bruco", "none"]]


BAND = {"on": True, "chatty": "normal", "night": False, "tips": True, "palette": "cobalt", "list": [
    {"id": "p", "variant": "passetto", "name": "P", "skin": {}}, {"id": "v", "variant": "ventosa", "name": "V", "skin": {}},
    {"id": "f", "variant": "facchino", "name": "F", "skin": {}}, {"id": "b1", "variant": "briciola", "name": "B", "skin": {}},
    {"id": "b2", "variant": "briciola", "name": "B", "skin": {}}, {"id": "m", "variant": "micio", "name": "M", "skin": {}},
]}
FACCHINO = """(() => { const m = window.CassettoMascots.world.mascots.find((x) => x.id === 'f');
    return { state: m.state, on: m.plat && m.plat.key, task: m.task && m.task.kind, prop: m.prop }; })()"""


def test_the_palette_is_switched_in_settings_and_no_mascot_is_orange(server, browser, home):
    core, srv = server()
    core.create_project(home / "projects" / "mascots", "Mascots")
    page, errors = with_mascots(browser, srv, THREE)
    page.wait_for_function("document.querySelectorAll('#mascots .mascot').length === 3", timeout=10000)
    body = "getComputedStyle(document.querySelector('#mascots .mascot')).getPropertyValue('--c-body').trim().toUpperCase()"
    assert page.evaluate(body) == "#2FA39A", "Passetto wears the palette's second body"
    assert "#F08A4B" not in page.evaluate("document.querySelector('#mascots .mascot-defs').innerHTML.toUpperCase()")
    page.click("#btn-settings")
    page.click(".set-tab[data-pane=mascots]")
    assert page.locator(".mascot-pal").count() == 6
    page.click(".mascot-pal[data-palette=plum]")
    assert json.loads(page.evaluate("localStorage.getItem('cassetto:mascots')"))["palette"] == "plum"
    assert page.evaluate(body) == "#3CC2AE", "and every one wearing the palette changes with it"
    assert page.get_attribute(".mascot-pal[data-palette=plum]", "aria-checked") == "true"
    shot(page, "mascots-03-palette")
    assert not [e for e in errors if "mascot" in e.lower() or "pageerror" in e.lower()], errors


def test_mascots_walk_across_plastico_scenes_at_an_angle_and_along_them_from_above(server, browser, home):
    core, srv = server()
    core.create_project(home / "projects" / "mascots", "Mascots")
    core.call_tool("world_add", {"scenes": [{"name": n, "id": i} for n, i in [("Harbour", "h"), ("Café Écluse", "c"), ("Tower", "t")]]})
    page, errors = with_mascots(browser, srv, BAND)
    pl = frame(page, "plastico")
    page.wait_for_function("document.querySelectorAll('#mascots .mascot').length === 6", timeout=15000)
    # at an angle (Plastico's camera at first): each scene's top is a surface
    page.wait_for_function("window.CassettoMascots.look().surfaces === 3", timeout=8000)
    page.evaluate("""(() => { const w = window.CassettoMascots.world, ss = w.surfaces; w.mascots.forEach((m, i) => { const b = ss[i % ss.length].box;
        m.task = null; m.state = 'fall'; m.x = (b.x0 + b.x1) / 2; m.y = b.y0 - 40; m.vx = 0; m.vy = 0; m.plat = null; m.surf = null; }); })()""")
    page.wait_for_function("window.CassettoMascots.world.mascots.filter((m) => m.surf).length >= 5", timeout=6000)
    shot(page, "mascots-04-plastico-angle")
    # turned: they stay on their spot of the scene
    page.evaluate("window.CassettoMascots.world.mascots.forEach((m) => { if (m.surf) { m.state = 'sit'; m.stateT = 0; m.timer = 60; } })")
    page.wait_for_timeout(1500)                       # those dropped on the same spot make room first
    before = page.evaluate("window.CassettoMascots.world.mascots.filter((m) => m.surf).map((m) => [m.id, m.surf.key, m.surf.u, m.surf.v])")
    pl.evaluate("(() => { const v = window.plastico.view, c = v.cameraState(); v.restoreCamera({ ...c, theta: c.theta + 0.5 }); })()")
    page.wait_for_timeout(300)
    after = {m[0]: m[1:] for m in page.evaluate("window.CassettoMascots.world.mascots.filter((m) => m.surf).map((m) => [m.id, m.surf.key, m.surf.u, m.surf.v])")}
    assert all(after.get(i) == [k, u, v] for i, k, u, v in before), "the same spot on the same scene"
    # from above (Map view): every scene is an edge, and those on a scene stand on its top edge
    pl.click("#z-top")
    page.wait_for_function("window.CassettoMascots.look().surfaces === 0", timeout=4000)
    page.wait_for_timeout(800)
    on = page.evaluate("window.CassettoMascots.world.mascots.filter((m) => m.plat && String(m.plat.key).startsWith('scene:')).length")
    assert on >= 4, f"{on} on a scene's top edge"
    shot(page, "mascots-05-plastico-above")
    # and back: onto the surfaces again
    pl.click("#z-top")
    page.wait_for_function("window.CassettoMascots.look().surfaces === 3", timeout=4000)
    page.wait_for_function("window.CassettoMascots.world.mascots.filter((m) => m.surf).length >= 3", timeout=4000)
    assert not [e for e in errors if "mascot" in e.lower() or "pageerror" in e.lower()], errors


def test_every_module_is_solid_to_them_and_facchino_helps_on_the_board(server, browser, home):
    core, srv = server()
    core.create_project(home / "projects" / "mascots", "Mascots")
    core.call_tool("world_add", {"scenes": [{"name": "Café Écluse", "id": "cafe"}]})
    core.call_tool("board_add", {"cards": [{"title": "Draw the harbour"}, {"title": "Write the café talk"}], "column": "To do"})
    page, errors = with_mascots(browser, srv, BAND)
    frame(page, "plastico")
    page.wait_for_function("document.querySelectorAll('#mascots .mascot').length === 6", timeout=15000)
    for tab, mid in [("Puzzle Charts", "puzzles"), ("Characters", "characters"), ("Assets", "assets"), ("Story", "story"), ("Board", "production")]:
        page.click(f"#tabs .tab >> text={tab}")
        frame(page, mid)
        page.wait_for_function(f"window.CassettoMascots.look().module === '{mid}' && (window.CassettoMascots.look().kinds.solid || 0) > 3", timeout=8000)
    look = page.evaluate("window.CassettoMascots.look()")
    assert look["kinds"].get("hollow", 0) >= 5, f"the board's columns are hollow boxes: {look}"
    bd = frame(page, "production")
    # a card picked: Facchino comes to it, into its column
    bd.click(".bcard >> nth=0")
    page.wait_for_function("window.CassettoMascots.look().focus && window.CassettoMascots.look().focus.kind === 'selected'")
    card = page.evaluate("window.CassettoMascots.look().focus.key")
    page.wait_for_function(f"(() => {{ const m = window.CassettoMascots.world.mascots.find((x) => x.id === 'f'); return m.plat && m.plat.key === {card}; }})()", timeout=15000)
    shot(page, "mascots-06-board-facchino")
    # writing in the card's title: it comes with a pencil
    bd.click(".insp textarea >> nth=0")
    page.keyboard.type(" at dawn", delay=60)
    page.wait_for_function("window.CassettoMascots.look().focus && window.CassettoMascots.look().focus.kind === 'typing'")
    for _ in range(40):
        if page.evaluate(FACCHINO)["prop"] == "pencil":
            break
        page.keyboard.type(" a", delay=100)
    assert page.evaluate(FACCHINO)["prop"] == "pencil", page.evaluate(FACCHINO)
    assert not [e for e in errors if "mascot" in e.lower() or "pageerror" in e.lower()], errors
