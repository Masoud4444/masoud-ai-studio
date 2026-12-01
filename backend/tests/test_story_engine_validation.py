import pytest
from pydantic import ValidationError

from backend.app.story_schemas import (
    StoryAct,
    StoryCreate,
    StorySceneCreate,
    StorySceneUpdate,
    StoryUpdate,
)


def test_story_and_scene_titles_reject_whitespace_and_trim_values():
    with pytest.raises(ValidationError):
        StoryCreate(project_id="p" * 36, title="   ")
    with pytest.raises(ValidationError):
        StorySceneCreate(title=" \t ")

    story = StoryCreate(project_id="p" * 36, title="  The Last Rose  ")
    scene = StorySceneCreate(title="  First Snow  ")
    assert story.title == "The Last Rose"
    assert scene.title == "First Snow"


def test_story_and_scene_updates_reject_blank_titles():
    with pytest.raises(ValidationError):
        StoryUpdate(expected_version=1, title="  ")
    with pytest.raises(ValidationError):
        StorySceneUpdate(expected_version=1, title="\n ")

    assert StoryUpdate(expected_version=1, title="  Revised Story ").title == "Revised Story"
    assert StorySceneUpdate(expected_version=1, title="  Revised Scene ").title == "Revised Scene"


def test_story_act_required_fields_are_trimmed_and_nonblank():
    with pytest.raises(ValidationError):
        StoryAct(act=" ", purpose="Setup", turning_point="Reveal")
    act = StoryAct(act="  Act One ", purpose=" Setup ", turning_point=" The reveal ")
    assert act.model_dump() == {
        "act": "Act One",
        "purpose": "Setup",
        "turning_point": "The reveal",
    }
