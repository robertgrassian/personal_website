"""Flip 7 scoreboards: the derived rules as pure functions, then the endpoints
against a real migrated database (same requires_db skip as test_me_api.py)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import Settings, get_settings
from app.core.db import get_sessionmaker
from app.main import create_app
from app.models.flip7 import CODE_ALPHABET
from app.services import flip7 as flip7_service
from app.services.flip7 import derive_game

requires_db = pytest.mark.skipif(not get_settings().database_url, reason="DATABASE_URL not set")

BASE = "/api/library/flip7/games"

ALICE, BOB, CAT = 1, 2, 3


def derive(rounds: list[dict[int, int]], first_rounds: dict[int, int] | None = None):
    """A game from one {player: points} dict per round, everyone in from round 1."""
    joined = first_rounds or {ALICE: 1, BOB: 1}
    return derive_game(
        "BCDF",
        1,
        [(player_id, f"P{player_id}", first) for player_id, first in joined.items()],
        [(p, i, pts) for i, scores in enumerate(rounds, 1) for p, pts in scores.items()],
    )


# ── Derived rules ─────────────────────────────────────────────────────────


def test_empty_game_is_in_round_one() -> None:
    game = derive_game("BCDF", 1, [], [])
    assert (game.round, game.waiting_on, game.winner_id, game.players) == (1, [], None, [])


def test_leader_first_with_running_totals() -> None:
    game = derive([{ALICE: 10, BOB: 30}, {ALICE: 5, BOB: 0}])
    assert [(p.id, p.total, p.scores) for p in game.players] == [
        (BOB, 30, [30, 0]),
        (ALICE, 15, [10, 5]),
    ]
    assert game.round == 3


def _order(game) -> list[tuple[int, int, int]]:
    return [(p.id, p.place, p.total) for p in game.players]


def test_order_holds_until_the_round_is_complete() -> None:
    first = {ALICE: 50, BOB: 40}
    # Bob's total passes Alice's at once, but he only moves up when she has scored.
    assert _order(derive([first, {BOB: 60}])) == [(ALICE, 1, 50), (BOB, 2, 100)]
    assert _order(derive([first, {BOB: 60, ALICE: 0}])) == [(BOB, 1, 100), (ALICE, 2, 50)]
    # In round 1 nobody has a place yet, so the order is who joined first.
    assert _order(derive([{BOB: 60}])) == [(ALICE, 1, 0), (BOB, 1, 60)]


def test_correcting_a_finished_round_reorders_at_once() -> None:
    assert _order(derive([{ALICE: 50, BOB: 90}, {ALICE: 5}]))[0] == (BOB, 1, 90)
    assert _order(derive([{ALICE: 50, BOB: 9}, {ALICE: 5}]))[0] == (ALICE, 1, 55)


def test_clearing_an_old_score_keeps_the_order_of_later_rounds() -> None:
    game = derive([{ALICE: 10}, {ALICE: 10, BOB: 90}])
    assert _order(game) == [(BOB, 1, 90), (ALICE, 2, 20)]


def test_round_waits_for_everyone_and_a_bust_counts_as_scored() -> None:
    game = derive([{ALICE: 0}])
    assert (game.round, game.waiting_on) == (1, [BOB])
    assert derive([{ALICE: 0, BOB: 0}]).round == 2


def test_no_winner_until_the_round_is_complete() -> None:
    assert derive([{ALICE: 171, BOB: 150}, {ALICE: 40}]).winner_id is None
    # Bob passes 200 in the same round and higher, so Bob wins.
    game = derive([{ALICE: 171, BOB: 150}, {ALICE: 40, BOB: 70}])
    assert (game.winner_id, game.waiting_on) == (BOB, [])


@pytest.mark.parametrize(("total", "wins"), [(199, False), (200, True)])
def test_the_line_is_exactly_200(total: int, wins: bool) -> None:
    game = derive([{ALICE: 100, BOB: 0}, {ALICE: total - 100, BOB: 0}])
    assert (game.winner_id == ALICE) is wins


def test_a_tie_at_the_top_plays_another_round() -> None:
    tied = [{ALICE: 100, BOB: 100}, {ALICE: 110, BOB: 110}]
    game = derive(tied)
    assert (game.winner_id, game.round, game.waiting_on) == (None, 3, [ALICE, BOB])
    assert derive([*tied, {ALICE: 0, BOB: 1}]).winner_id == BOB


def test_late_joiner_does_not_reopen_earlier_rounds() -> None:
    game = derive([{ALICE: 10, BOB: 20}], {ALICE: 1, BOB: 1, CAT: 2})
    assert (game.round, game.waiting_on) == (2, [ALICE, BOB, CAT])


def test_a_cleared_score_brings_its_round_back() -> None:
    game = derive([{ALICE: 10}, {ALICE: 10, BOB: 10}])
    assert (game.round, game.waiting_on) == (1, [BOB])


# ── Endpoints ─────────────────────────────────────────────────────────────


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


def _sql(statement: str, **params) -> None:
    with get_sessionmaker()() as session:
        session.execute(text(statement), params)
        session.commit()


def _reset_create_budget() -> None:
    _sql("DELETE FROM rate_limits WHERE bucket = 'flip7_create'")


@pytest.fixture
def code(client: TestClient):
    _reset_create_budget()
    created = client.post(BASE)
    assert created.status_code == 201
    code = created.json()["code"]
    try:
        yield code
    finally:
        _sql("DELETE FROM flip7.games WHERE code = :code", code=code)
        _reset_create_budget()


def _add(client: TestClient, code: str, name: str) -> int:
    res = client.post(f"{BASE}/{code}/players", json={"name": name})
    assert res.status_code == 201, res.text
    return next(p["id"] for p in res.json()["players"] if p["name"] == name)


def _score(client: TestClient, code: str, player: int, round_number: int, points: int):
    return client.put(
        f"{BASE}/{code}/players/{player}/scores/{round_number}", json={"points": points}
    )


@requires_db
def test_play_a_game_through(client, code) -> None:
    assert len(code) == 4 and set(code) <= set(CODE_ALPHABET)
    alice, bob = _add(client, code, "Alice"), _add(client, code, "Bob")

    _score(client, code, alice, 1, 100)
    body = _score(client, code, bob, 1, 120).json()
    assert [p["name"] for p in body["players"]] == ["Bob", "Alice"]
    assert (body["round"], body["waitingOn"]) == (2, [alice, bob])

    _score(client, code, alice, 2, 100)
    body = _score(client, code, bob, 2, 60).json()
    assert body["winnerId"] == alice

    # A correction can take the win away again.
    body = _score(client, code, alice, 2, 10).json()
    assert body["winnerId"] is None
    # Any phone sees the same thing, in either case.
    assert client.get(f"{BASE}/{code.lower()}").json() == body


@requires_db
def test_bust_rest_fills_only_the_gaps_and_only_once(client, code) -> None:
    alice, bob, cat = (_add(client, code, name) for name in ("Alice", "Bob", "Cat"))
    _score(client, code, bob, 1, 40)

    body = client.post(f"{BASE}/{code}/rounds/1/bust-rest").json()
    assert {p["id"]: p["scores"] for p in body["players"]} == {alice: [0], bob: [40], cat: [0]}
    assert (body["round"], body["waitingOn"]) == (2, [alice, bob, cat])

    # A double tap must not bust everyone in round 2 as well.
    again = client.post(f"{BASE}/{code}/rounds/1/bust-rest")
    assert again.status_code == 200
    assert again.json()["players"] == body["players"]
    assert client.post(f"{BASE}/{code}/rounds/3/bust-rest").status_code == 409


@requires_db
def test_bust_rest_can_finish_the_game_but_not_play_on(client, code) -> None:
    alice = _add(client, code, "Alice")
    _add(client, code, "Bob")
    for round_number in (1, 2):
        _score(client, code, alice, round_number, 100)
        body = client.post(f"{BASE}/{code}/rounds/{round_number}/bust-rest").json()
    assert body["winnerId"] == alice
    after = client.post(f"{BASE}/{code}/rounds/{body['round']}/bust-rest").json()
    assert after["players"] == body["players"]


@requires_db
def test_restart_keeps_the_players_and_clears_an_unfinished_game(client, code) -> None:
    alice, bob = _add(client, code, "Alice"), _add(client, code, "Bob")
    _score(client, code, alice, 1, 30)
    _score(client, code, bob, 1, 40)
    # Joins in round 2, but has to be in from round 1 of the next game.
    cat = _add(client, code, "Cat")
    seen = _score(client, code, bob, 2, 10).json()
    assert seen["winnerId"] is None

    response = client.post(f"{BASE}/{code}/restart", json={"version": seen["version"]})
    assert response.status_code == 200
    body = response.json()
    assert body["code"] == code
    assert body["version"] > seen["version"]
    assert (body["round"], body["waitingOn"]) == (1, [alice, bob, cat])
    assert [(p["name"], p["total"], p["scores"]) for p in body["players"]] == [
        ("Alice", 0, []),
        ("Bob", 0, []),
        ("Cat", 0, []),
    ]


@requires_db
def test_restart_reopens_a_won_game(client, code) -> None:
    alice = _add(client, code, "Alice")
    _score(client, code, alice, 1, 100)
    won = _score(client, code, alice, 2, 100).json()
    assert won["winnerId"] == alice
    body = client.post(f"{BASE}/{code}/restart", json={"version": won["version"]}).json()
    assert (body["winnerId"], body["round"]) == (None, 1)


@requires_db
def test_a_stale_restart_cannot_wipe_the_new_game(client, code) -> None:
    alice = _add(client, code, "Alice")
    seen = _score(client, code, alice, 1, 30).json()["version"]
    assert client.post(f"{BASE}/{code}/restart", json={"version": seen}).status_code == 200
    fresh = _score(client, code, alice, 1, 12).json()

    assert client.post(f"{BASE}/{code}/restart", json={"version": seen}).status_code == 409
    assert client.get(f"{BASE}/{code}").json() == fresh


@requires_db
def test_undo_restart_brings_the_last_game_back(client, code) -> None:
    alice, bob = _add(client, code, "Alice"), _add(client, code, "Bob")
    _score(client, code, alice, 1, 30)
    _score(client, code, bob, 1, 0)
    # A late joiner, who must not owe round 1 afterwards.
    _add(client, code, "Cat")
    before = _score(client, code, bob, 2, 10).json()
    assert before["canUndoRestart"] is False

    restarted = client.post(f"{BASE}/{code}/restart", json={"version": before["version"]}).json()
    assert restarted["canUndoRestart"] is True
    # Other phones learn of the offer by polling.
    assert client.get(f"{BASE}/{code}").json() == restarted

    response = client.post(f"{BASE}/{code}/undo-restart")
    assert response.status_code == 200
    restored = response.json()
    assert restored["version"] > restarted["version"]
    assert {**restored, "version": 0} == {**before, "version": 0}
    assert client.get(f"{BASE}/{code}").json() == restored

    # A second phone asking for the same undo changes nothing.
    assert client.post(f"{BASE}/{code}/undo-restart").status_code == 409
    assert client.get(f"{BASE}/{code}").json() == restored

    # The restored game can be restarted and undone again.
    client.post(f"{BASE}/{code}/restart", json={"version": restored["version"]})
    again = client.post(f"{BASE}/{code}/undo-restart").json()
    assert again["players"] == before["players"]


@requires_db
@pytest.mark.parametrize("change", ["score", "player"])
def test_undo_restart_ends_once_the_new_game_changes(client, code, change) -> None:
    alice = _add(client, code, "Alice")
    assert client.post(f"{BASE}/{code}/undo-restart").status_code == 409
    seen = _score(client, code, alice, 1, 30).json()["version"]
    client.post(f"{BASE}/{code}/restart", json={"version": seen})

    # A refused write is not a change.
    assert _score(client, code, alice, 5, 10).status_code == 409
    assert client.get(f"{BASE}/{code}").json()["canUndoRestart"] is True

    if change == "score":
        _score(client, code, alice, 1, 12)
    else:
        _add(client, code, "Bob")
    fresh = client.get(f"{BASE}/{code}").json()
    assert fresh["canUndoRestart"] is False
    assert client.post(f"{BASE}/{code}/undo-restart").status_code == 409
    assert client.get(f"{BASE}/{code}").json() == fresh


@requires_db
def test_restart_leaves_other_games_alone(client, code) -> None:
    _score(client, code, _add(client, code, "Alice"), 1, 30)
    before = client.get(f"{BASE}/{code}").json()
    other = client.post(BASE).json()
    try:
        path = f"{BASE}/{other['code']}/restart"
        assert client.post(path, json={"version": other["version"]}).status_code == 200
        assert client.get(f"{BASE}/{code}").json() == before
    finally:
        _sql("DELETE FROM flip7.games WHERE code = :code", code=other["code"])


@requires_db
def test_a_repeated_save_does_not_count_twice(client, code) -> None:
    alice = _add(client, code, "Alice")
    _add(client, code, "Bob")
    first = _score(client, code, alice, 1, 25).json()
    second = _score(client, code, alice, 1, 25).json()
    assert second["players"][0]["total"] == 25
    assert second["version"] > first["version"]


@requires_db
def test_refusals_leave_the_game_untouched(client, code) -> None:
    alice = _add(client, code, "Alice")
    _add(client, code, "Bob")
    before = client.get(f"{BASE}/{code}").json()

    assert client.post(f"{BASE}/{code}/players", json={"name": "aLiCe "}).status_code == 409
    assert client.post(f"{BASE}/{code}/players", json={"name": "   "}).status_code == 422
    assert client.post(f"{BASE}/{code}/players", json={"name": "a\u0000b"}).status_code == 422
    assert _score(client, code, alice, 2, 10).status_code == 409
    assert _score(client, code, alice, 1, 172).status_code == 422
    assert _score(client, code, alice, 1, -1).status_code == 422
    assert client.get(f"{BASE}/{code}").json() == before


@requires_db
def test_a_finished_game_takes_corrections_only(client, code) -> None:
    alice = _add(client, code, "Alice")
    _score(client, code, alice, 1, 150)
    assert _score(client, code, alice, 2, 60).json()["winnerId"] == alice
    assert _score(client, code, alice, 3, 10).status_code == 409
    assert client.post(f"{BASE}/{code}/players", json={"name": "Bob"}).status_code == 409
    assert _score(client, code, alice, 2, 70).json()["winnerId"] == alice


@requires_db
def test_clear_a_score_and_remove_a_player(client, code) -> None:
    alice, bob = _add(client, code, "Alice"), _add(client, code, "Bob")
    _score(client, code, alice, 1, 25)
    body = client.delete(f"{BASE}/{code}/players/{alice}/scores/1").json()
    assert body["waitingOn"] == [alice, bob]

    _score(client, code, alice, 1, 30)
    body = client.delete(f"{BASE}/{code}/players/{bob}").json()
    assert [p["id"] for p in body["players"]] == [alice]
    assert body["round"] == 2


@requires_db
def test_a_player_of_another_game_is_404(client, code) -> None:
    other = client.post(BASE).json()["code"]
    try:
        stranger = _add(client, other, "Zoe")
        assert _score(client, code, stranger, 1, 5).status_code == 404
        assert client.delete(f"{BASE}/{code}/players/{stranger}").status_code == 404
    finally:
        _sql("DELETE FROM flip7.games WHERE code = :code", code=other)


@requires_db
def test_player_cap(client, code) -> None:
    for i in range(flip7_service.MAX_PLAYERS):
        _add(client, code, f"P{i}")
    assert client.post(f"{BASE}/{code}/players", json={"name": "Extra"}).status_code == 409


@requires_db
def test_unknown_or_malformed_code(client, code) -> None:
    # A vowel never appears in a code, so this cannot exist.
    assert client.get(f"{BASE}/AAAA").status_code == 404
    assert client.post(f"{BASE}/AAAA/players", json={"name": "Alice"}).status_code == 404
    assert client.get(f"{BASE}/BCDFG").status_code == 422


@requires_db
def test_creating_clears_out_idle_games(client, code) -> None:
    _sql("UPDATE flip7.games SET updated_at = now() - interval '8 days' WHERE code = :c", c=code)
    fresh = client.post(BASE).json()["code"]
    try:
        assert client.get(f"{BASE}/{fresh}").status_code == 200
        if fresh != code:
            assert client.get(f"{BASE}/{code}").status_code == 404
    finally:
        _sql("DELETE FROM flip7.games WHERE code = :code", code=fresh)


@requires_db
def test_creating_is_limited_site_wide(client, code) -> None:
    _sql(
        "UPDATE rate_limits SET count = :n WHERE bucket = 'flip7_create'",
        n=flip7_service.CREATE_LIMIT_MAX,
    )
    refused = client.post(BASE)
    assert refused.status_code == 429
    assert "Retry-After" in refused.headers


@requires_db
def test_a_full_table_never_meets_the_write_limit(client, code) -> None:
    """Twenty players join, score, and correct every score, all inside one window."""
    players = [_add(client, code, f"P{i}") for i in range(flip7_service.MAX_PLAYERS)]
    for points in (10, 20):
        for player in players:
            assert _score(client, code, player, 1, points).status_code == 200


@requires_db
def test_flooding_one_game_is_refused_and_leaves_others_alone(client, code) -> None:
    alice = _add(client, code, "Alice")
    # Refused requests are charged as well: round 9 has not been reached.
    _sql("UPDATE flip7.games SET write_count = 0 WHERE code = :c", c=code)
    for _ in range(flip7_service.WRITE_LIMIT_MAX):
        assert _score(client, code, alice, 9, 1).status_code == 409
    before = client.get(f"{BASE}/{code}")
    assert before.status_code == 200  # reading still works

    refused = _score(client, code, alice, 1, 50)
    assert refused.status_code == 429
    assert "Retry-After" in refused.headers
    assert client.get(f"{BASE}/{code}").json() == before.json()

    other = client.post(BASE).json()["code"]
    try:
        _add(client, other, "Bob")
    finally:
        _sql("DELETE FROM flip7.games WHERE code = :code", code=other)

    # The window passing opens the game again.
    _sql(
        "UPDATE flip7.games SET write_window_start = now() - interval '61 seconds' WHERE code = :c",
        c=code,
    )
    assert _score(client, code, alice, 1, 50).status_code == 200


def test_every_write_is_refused_on_preview() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(app_env="preview")
    client = TestClient(app)
    writes = [
        client.post(BASE),
        client.post(f"{BASE}/BCDF/players", json={"name": "Alice"}),
        client.delete(f"{BASE}/BCDF/players/1"),
        client.put(f"{BASE}/BCDF/players/1/scores/1", json={"points": 1}),
        client.delete(f"{BASE}/BCDF/players/1/scores/1"),
        client.post(f"{BASE}/BCDF/rounds/1/bust-rest"),
        client.post(f"{BASE}/BCDF/restart", json={"version": 1}),
        client.post(f"{BASE}/BCDF/undo-restart"),
    ]
    assert [w.status_code for w in writes] == [503] * 8
