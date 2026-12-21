from dataclasses import replace
from uuid import uuid4

import pytest

from openmind import learning_ledger as ledger
from openmind.curated import QUESTIONS


def test_batch_answer_sheet_keeps_each_blank_in_its_original_position():
    preview = ledger.parse_sheet("A,,?,跳,D", ["ABCD"] * 5)
    assert [(answer.choice, answer.confidence) for answer in preview] == [
        ("A", "confident"),
        (None, "unanswered"),
        (None, "unknown"),
        (None, "self_skipped"),
        ("D", "confident"),
    ]


def test_sheet_normalizes_punctuation_and_keeps_missing_tail_slots():
    preview = ledger.parse_sheet("，Ｂ？\r\n√?， × \n稍后,？", ["ABCD"] * 2 + ["√×"] * 5)
    assert [(answer.choice, answer.confidence) for answer in preview] == [
        (None, "unanswered"),
        ("B", "uncertain"),
        ("√", "uncertain"),
        ("×", "confident"),
        (None, "unanswered"),
        (None, "unknown"),
        (None, "unanswered"),
    ]


@pytest.mark.parametrize(
    "sheet, position",
    [("A,√,", 3), ("A,√,?", 3), ("√,×", 1), ("A,B", 2), ("AB", 1), ("A??", 1), ("??", 1)],
)
def test_sheet_reports_the_excess_or_invalid_slot_instead_of_guessing(sheet, position):
    with pytest.raises(ValueError, match=f"第 {position} 项"):
        ledger.parse_sheet(sheet, ["ABCD", "√×"])


def test_blank_needs_explicit_confirmation_to_be_recorded_as_unanswered():
    token = uuid4()
    with pytest.raises(ValueError, match="留空"):
        ledger.submit(QUESTIONS, "A,,?,跳,D", token)
    attempts = ledger.submit(QUESTIONS, "A,,?,跳,D", token, confirm_blanks=True)
    assert len(attempts) == 5
    assert attempts[1].confidence == "unanswered"
    assert attempts[1].correct is None


def test_curated_batch_grades_each_topic_and_keeps_confidence_separate():
    attempts = ledger.submit(QUESTIONS, "A，B?，?，跳，D", uuid4())
    assert [(a.topic, a.confidence, a.correct) for a in attempts] == [
        ("栈的先进后出", "confident", True),
        ("循环队列判空", "uncertain", True),
        ("循环队列判满", "unknown", None),
        ("共享栈", "self_skipped", None),
        ("循环队列长度", "confident", False),
    ]


def test_retrying_a_confirmed_batch_produces_no_new_attempts():
    token = uuid4()
    first = ledger.submit(QUESTIONS, "A,B?,?,跳,D", token)
    assert ledger.submit(QUESTIONS, "A,B?,?,跳,D", token, history=first) == []
    assert len(first) == 5
    assert {a.batch_token for a in first} == {token}


def test_true_false_items_accept_only_judgments():
    items = [dict(QUESTIONS[0], options=["√", "×"], answer="×")]
    assert ledger.submit(items, "×？", uuid4())[0].correct
    with pytest.raises(ValueError):
        ledger.submit(items, "A", uuid4())


def test_a_student_confirmed_key_can_be_graded_without_becoming_independent_evidence():
    token = uuid4()
    imported = dict(QUESTIONS[0], verification_status="user_confirmed")
    history = ledger.submit([imported], "A", token)
    assert history[0].correct and history[0].solution_viewed
    assert ledger.replay(history, token).mastery == {"栈的先进后出": "needs_verification"}


def test_all_correct_repeats_still_require_five_independent_retests():
    original = ledger.submit(QUESTIONS, "A,B?,?,跳,D", uuid4())
    token = uuid4()
    repeated = ledger.submit(QUESTIONS, "A,B,D,C,B", token, history=original)
    summary = ledger.replay(original + repeated, token)
    assert summary.queue == [
        "栈的先进后出",
        "循环队列判空",
        "循环队列判满",
        "共享栈",
        "循环队列长度",
    ]
    assert set(summary.mastery.values()) == {"needs_verification"}
    assert (summary.retest.passed, summary.retest.total, summary.retest.not_started) == (0, 5, 5)


def test_first_attempt_and_retest_rate_distinguish_same_question_id_in_different_topics():
    stack = dict(QUESTIONS[0], id="question1")
    series = dict(stack, topic="等差数列", answer="B")
    first, repeat = uuid4(), uuid4()
    history = ledger.submit([stack], "A", uuid4()) + ledger.submit([series], "B", first)
    initial = ledger.replay(history, first)
    assert initial.mastery == {"栈的先进后出": "verified_once", "等差数列": "verified_once"}
    assert initial.queue == [] and initial.retest.total == 0

    history += ledger.submit([series], "B", repeat)
    repeated = ledger.replay(history, repeat)
    assert repeated.mastery["等差数列"] == "needs_verification"
    assert repeated.queue == ["等差数列"]
    assert repeated.retest.total == repeated.retest.not_started == 1

    history += ledger.submit([dict(stack, id="question2")], "A", uuid4())
    history += ledger.submit([dict(series, id="question2", variant=True)], "B", uuid4())
    retested = ledger.replay(history, repeat)
    assert retested.queue == []
    assert retested.retest.total == retested.retest.passed == 1


def test_replay_prioritizes_wrong_and_unknown_before_uncertain_and_keeps_all_three():
    token = uuid4()
    history = ledger.submit(QUESTIONS, "A, B?, ?, 跳, D", token)
    summary = ledger.replay(history, token)
    assert summary.counts == {"right": 2, "wrong": 1, "unknown": 1, "self_skipped": 1}
    assert summary.mastery == {
        "栈的先进后出": "verified_once",
        "循环队列判空": "needs_verification",
        "循环队列判满": "needs_remediation",
        "共享栈": "unverified",
        "循环队列长度": "needs_remediation",
    }
    assert summary.queue == ["循环队列判满", "循环队列长度", "循环队列判空"]
    assert summary.retest.total == summary.retest.not_started == 3
    assert summary.retest.passed == 0


def test_skipped_and_blank_defer_the_round_without_erasing_existing_evidence():
    first = ledger.submit(QUESTIONS[:2], "A,A", uuid4())
    token = uuid4()
    later = ledger.submit(QUESTIONS[:2], ",跳", token, confirm_blanks=True, history=first)
    summary = ledger.replay(first + later, token)
    assert summary.mastery == {"栈的先进后出": "verified_once", "循环队列判空": "needs_remediation"}
    assert summary.queue == []
    assert summary.retest.total == 0


def test_replay_never_promotes_a_repeat_aid_or_unverified_key():
    first = ledger.submit(QUESTIONS[:1], "A", uuid4())
    token = uuid4()
    questions = [*QUESTIONS[:3], dict(QUESTIONS[3], verification_status="unverified")]
    later = ledger.submit(questions, "A,B,D,C", token, history=first)
    later[1] = replace(later[1], hints_used=1)
    later[2] = replace(later[2], solution_viewed=True)
    summary = ledger.replay(first + later, token)
    assert summary.mastery == {
        "栈的先进后出": "needs_verification",
        "循环队列判空": "needs_verification",
        "循环队列判满": "needs_verification",
        "共享栈": "unverified",
    }
    assert summary.counts == {"right": 3, "unverified": 1}


def test_only_two_recent_independent_passes_including_a_variant_can_promote_a_topic():
    stack = QUESTIONS[0]
    first = ledger.submit([stack], "A", uuid4())
    second = ledger.submit([dict(stack, id="next")], "A", uuid4())
    topic = "栈的先进后出"
    assert ledger.replay(first + second, second[0].batch_token).mastery[topic] == "verified_once"
    variant = ledger.submit([dict(stack, id="reverse", variant=True)], "A", uuid4())
    history = first + second + variant
    assert ledger.replay(history, variant[0].batch_token).mastery[topic] == "provisionally_mastered"
    miss = ledger.submit([dict(stack, id="miss", variant=True)], "B", uuid4())
    assert ledger.replay(history + miss, miss[0].batch_token).mastery[topic] == "needs_remediation"


def test_first_unseen_verified_variant_counts_once_even_if_later_retests_improve():
    token = uuid4()
    history = ledger.submit(QUESTIONS, "A,B?,?,跳,D", token)
    items = [dict(QUESTIONS[i], id=f"new-{i}", variant=True) for i in [1, 2]]
    retests = ledger.submit(items, "B,D", uuid4())
    retests[1] = replace(retests[1], hints_used=2)
    later = ledger.submit([dict(items[1], id="another")], "D", uuid4())
    rate = ledger.replay(history + retests + later, token, missing={"循环队列长度"}).retest
    assert (rate.passed, rate.total, rate.assisted, rate.missing, rate.not_started) == (
        1,
        3,
        1,
        1,
        0,
    )


def test_ineligible_retests_do_not_displace_wrong_or_abandoned_first_variants():
    token = uuid4()
    history = ledger.submit(QUESTIONS, "A,B?,?,跳,D", token)
    history += ledger.submit([dict(QUESTIONS[1], variant=True)], "B", uuid4())
    draft = dict(QUESTIONS[2], id="draft", variant=True, verification_status="unverified")
    history += ledger.submit([draft], "D", uuid4())
    items = [dict(QUESTIONS[i], id=f"new-{i}", variant=True) for i in [1, 2, 4]]
    history += ledger.submit(items, "A,跳,?", uuid4())
    rate = ledger.replay(history, token).retest
    assert (rate.total, rate.passed, rate.assisted, rate.failed, rate.abandoned) == (3, 0, 0, 2, 1)


def test_unresolved_convention_suspends_only_affected_topics_including_prior_evidence():
    first = ledger.submit(QUESTIONS, "A,B,D,C,B", uuid4())
    token = uuid4()
    history = first + ledger.submit(QUESTIONS, "B,A,?,跳,C", token)
    summary = ledger.replay(
        history, token, suspended={"循环队列判空", "循环队列判满", "循环队列长度"}
    )
    assert summary.mastery == {
        "栈的先进后出": "needs_remediation",
        "循环队列判空": "conflict_suspended",
        "循环队列判满": "conflict_suspended",
        "共享栈": "verified_once",
        "循环队列长度": "conflict_suspended",
    }
    assert summary.counts == {"wrong": 1, "self_skipped": 1}
    assert summary.queue == ["栈的先进后出"]
    assert summary.retest.total == 1


def test_replaying_an_active_convention_regrades_original_choices_without_mutating_them():
    token = uuid4()
    history = ledger.submit(QUESTIONS, "B,D,B,跳,C?", token)
    keys = {(token, "queue-empty"): "D", (token, "queue-full"): "B", (token, "queue-length"): "C"}
    tail = ledger.replay(history, token, answer_keys=keys)
    assert tail.counts == {"right": 3, "wrong": 1, "self_skipped": 1}
    assert tail.queue == ["栈的先进后出", "循环队列长度"]
    assert tail.mastery["循环队列判满"] == "verified_once"
    assert tail.mastery["循环队列长度"] == "needs_verification"
    assert ledger.replay(history, token).counts == {"wrong": 4, "self_skipped": 1}
    assert history[-1].choice == "C" and history[-1].correct is False


def test_dispute_excludes_one_attempt_but_keeps_prior_evidence_and_first_try_history():
    first = ledger.submit(QUESTIONS[:1], "A", uuid4())
    token = uuid4()
    history = first + ledger.submit(QUESTIONS[:2], "B,A", token)
    disputed = {(token, "stack-order"), (token, "queue-empty")}
    held = ledger.replay(history, token, disputed=disputed)
    assert held.counts == {}
    assert held.mastery == {"栈的先进后出": "verified_once", "循环队列判空": "conflict_suspended"}
    assert held.queue == [] and held.retest.total == 0
    withdrawn = ledger.replay(history, token)
    assert withdrawn.queue == ["栈的先进后出", "循环队列判空"]
    next_token = uuid4()
    repeated = history + ledger.submit(QUESTIONS[1:2], "B", next_token)
    replay = ledger.replay(repeated, next_token, disputed=disputed)
    assert replay.mastery["循环队列判空"] == "needs_verification"


def test_an_ungraded_choice_cannot_become_wrong_when_a_resolution_omits_its_answer_key():
    token = uuid4()
    held = ledger.submit(QUESTIONS[4:], "C", token, suspended={"循环队列长度"})
    assert held[0].choice == "C" and held[0].correct is None
    partial = ledger.replay(held, token, answer_keys={(token, "queue-full"): "B"})
    assert partial.counts == {} and partial.queue == []
    assert partial.mastery == {"循环队列长度": "conflict_suspended"}
    resolved = ledger.replay(held, token, answer_keys={(token, "queue-length"): "C"})
    assert resolved.counts == {"right": 1}
    assert resolved.mastery == {"循环队列长度": "verified_once"}


def test_each_attempt_uses_its_own_option_order_and_a_missing_match_is_not_evidence():
    old, new = uuid4(), uuid4()
    original = ledger.submit(QUESTIONS[1:3], "D,B", old)
    repeat = ledger.submit(QUESTIONS[1:3], "D,C", new)
    keys = {
        (old, "queue-empty"): None,
        (old, "queue-full"): None,
        (new, "queue-empty"): "D",
        (new, "queue-full"): "C",
    }
    paused = ledger.replay(original, old, answer_keys=keys)
    assert paused.counts == {} and paused.queue == []
    assert paused.mastery == {
        "循环队列判空": "conflict_suspended",
        "循环队列判满": "conflict_suspended",
    }
    updated = ledger.replay(original + repeat, new, answer_keys=keys)
    assert updated.counts == {"right": 2}
    assert updated.mastery == {
        "循环队列判空": "needs_verification",
        "循环队列判满": "needs_verification",
    }
