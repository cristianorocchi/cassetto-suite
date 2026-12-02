"""The mascots in a real browser: they come in, stand on the interface, can be dragged, poked and thrown, and
Settings › Mascots changes them. The engine itself is tested without a browser in tests/mascots.test.mjs.

Needs Playwright and Chrome (or Playwright's Chromium); skipped otherwise.
"""
from __future__ import annotations

import json

import pytest

pytest.importorskip("playwright.sync_api")
from test_suite_e2e import browser, frame, open_shell, server, shot  # noqa: E402,F401 - the same browser and server

THREE = {"on": True, "chatty": "normal", "night": False, "tips": True, "list": [
    {"id": "a", "variant": "passetto", "name": "Passetto", "skin": {"body": "orange"}},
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
