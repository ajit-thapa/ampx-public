import pytest


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
def own_database(tmp_path, monkeypatch):
    """Each test gets its own hearth.db instead of sharing one in the test config folder."""
    from custom_components.hearth.database_feature import HearthDatabase

    monkeypatch.setattr(HearthDatabase, "paths", lambda self: (tmp_path / "db" / "hearth.db", tmp_path / "db" / "copy" / "hearth.db"))
    (tmp_path / "db").mkdir()
