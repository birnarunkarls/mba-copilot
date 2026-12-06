"""The quiz: reading the model's reply and the endpoint's guard rails."""

import json

from serverless.backend.index import parse_quiz

PASSAGES = [{"filename": "a.pdf", "text": "A"}, {"filename": "b.pdf", "text": "B"}]


def _item(**changes: object) -> dict[str, object]:
    item = {
        "question": "Q?",
        "options": ["right", "w1", "w2", "w3"],
        "answer": 0,
        "explanation": "Because.",
        "excerpt": 2,
    }
    return {**item, **changes}


def test_shuffled_options_keep_the_right_answer_and_source() -> None:
    reply = "```json\n" + json.dumps({"questions": [_item()]}) + "\n```"
    for _ in range(20):
        [question] = parse_quiz(reply, PASSAGES)
        assert question["options"][question["answer"]] == "right"
        assert question["source"] == "b.pdf"


def test_malformed_questions_are_dropped() -> None:
    bad = [
        _item(options=["a", "b"]),
        _item(answer=4),
        _item(answer=True),
        _item(question=""),
        _item(options=["x", "x", "y", "z"]),
        "not a question",
    ]
    reply = json.dumps({"questions": [*bad, _item(excerpt=99)]})
    [question] = parse_quiz(reply, PASSAGES)
    assert question["source"] == ""


def test_unreadable_reply_gives_no_questions() -> None:
    assert parse_quiz("Sorry, I can't.", PASSAGES) == []
    assert parse_quiz('{"questions": 3}', PASSAGES) == []
