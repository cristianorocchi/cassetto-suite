"""Plan-only items (locks, the states a way or scene is open in) marked done in the game: they leave the
plan-only list, stay marked across saves, and come back when what they say changes."""
from __future__ import annotations

import json
import sys

import pytest

from conftest import ROOT, make_godot_game

sys.path.insert(0, str(ROOT / "plastico" / "tests"))


def T(core, _tool, **args):
    return core.call_tool(_tool, args)


@pytest.fixture(autouse=True)
def with_core_tools(core):
    from cassetto.core.tools import core_tools
    core.extra_tools = core_tools(core)


@pytest.fixture
def linked(core, home):
    game = make_godot_game(home / "game")
    core.create_project(home / "p", "P", {"plastico": {"godot": str(game)}})
    return core


def test_marking_moves_items_and_a_change_brings_them_back(linked):
    T(linked, "world_set_way", **{"from": "square", "to": "shop", "fields": {"lock": {"needs": "key", "type": "item"}}})
    out = T(linked, "world_pending_build")
    ids = [x["id"] for x in out["plan_only"]]
    assert "lock:square>shop" in ids and out["done_in_game"] == []
    r = T(linked, "world_mark_done", ids=["lock:square>shop"])
    assert "lock:square>shop" in r["done_in_game"] and "lock:square>shop" not in r["plan_only"]
    w = json.loads((linked.project.path / "plastico" / "world.json").read_text(encoding="utf-8"))
    assert "lock:square>shop" in w["done_in_game"]
    out = T(linked, "world_pending_build")
    assert [x["id"] for x in out["done_in_game"]] == ["lock:square>shop"]
    # another key: the game no longer does what the plan says
    T(linked, "world_set_way", **{"from": "square", "to": "shop", "fields": {"lock": {"needs": "badge", "type": "item"}}})
    out = T(linked, "world_pending_build")
    assert "lock:square>shop" in [x["id"] for x in out["plan_only"]] and out["done_in_game"] == []


def test_unmark_and_refuse_unknown_ids(linked):
    T(linked, "world_set_way", **{"from": "square", "to": "shop", "fields": {"lock": {"needs": "key", "type": "item"}}})
    T(linked, "world_mark_done", ids=["lock:square>shop"])
    r = T(linked, "world_mark_done", ids=["lock:square>shop"], done=False)
    assert "lock:square>shop" in r["plan_only"] and r["done_in_game"] == []
    with pytest.raises(Exception) as e:
        T(linked, "world_mark_done", ids=["lock:nowhere>else"])
    assert "Not plan-only items" in str(e.value)


def test_marks_survive_normalize():
    from plastico import store
    w = store.normalize({"done_in_game": {"lock:a>b": "text", "": "x", "bad": 3}})
    assert w["done_in_game"] == {"lock:a>b": "text"}
    assert store.normalize({})["done_in_game"] == {}
