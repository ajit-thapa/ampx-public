"""The nightly copy to Appwrite, against a small stand-in server that speaks the real upload format."""

import re
import zipfile
from datetime import timedelta
from io import BytesIO

import pytest
from aiohttp import web
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.hearth import appwrite
from custom_components.hearth.const import DOMAIN

from .test_care_feature import _setup

KEY = "standard_very_secret"


class Server:
    """Buckets and files the way Appwrite keeps them: pieces, sizes, error types."""

    def __init__(self) -> None:
        self.bucket, self.files, self.meta, self.fail_after, self.deny = None, {}, {}, None, ""

    def app(self) -> web.Application:
        app = web.Application(client_max_size=50_000_000)
        r = app.router
        r.add_get("/v1/health/version", lambda _r: self._ok({"version": "1.8.0"}))
        r.add_get("/v1/tablesdb", lambda _r: self._ok({"total": 0, "databases": []}))
        r.add_get("/v1/storage/buckets/{b}", self.get_bucket)
        r.add_post("/v1/storage/buckets", self.make_bucket)
        r.add_get("/v1/storage/buckets/{b}/files", self.list_files)
        r.add_post("/v1/storage/buckets/{b}/files", self.put)
        r.add_get("/v1/storage/buckets/{b}/files/{f}/download", self.get)
        r.add_delete("/v1/storage/buckets/{b}/files/{f}", self.drop)
        return app

    async def _ok(self, body, status=200):
        return web.json_response(body, status=status)

    def _err(self, kind, code, message="x"):
        return web.json_response({"type": kind, "code": code, "message": message}, status=code)

    async def get_bucket(self, req):
        assert req.headers["X-Appwrite-Key"] == KEY and req.headers["X-Appwrite-Project"] == "home1"
        return web.json_response(self.bucket) if self.bucket else self._err("storage_bucket_not_found", 404)

    async def make_bucket(self, req):
        body = await req.json()
        self.bucket = {"$id": body["bucketId"], "$permissions": body["permissions"]}
        return web.json_response(self.bucket, status=201)

    async def list_files(self, _req):
        if not self.bucket:
            return self._err("storage_bucket_not_found", 404)
        return web.json_response({"total": len(self.files), "files": list(self.meta.values())[:25]})

    async def put(self, req):
        if self.deny:
            return self._err("general_unauthorized_scope", 401, f'app (role: applications) missing scopes (["{self.deny}"])')
        form = await req.post()
        fid, part = form["fileId"], form["file"].file.read()
        span = re.match(r"bytes (\d+)-(\d+)/(\d+)$", req.headers.get("Content-Range", f"bytes 0-{len(part) - 1}/{len(part)}"))
        start, end, total = (int(x) for x in span.groups())
        assert end - start + 1 == len(part) and (end + 1 == total or len(part) == appwrite.CHUNK)
        assert start == 0 or req.headers["X-Appwrite-ID"] == fid
        if self.fail_after is not None and start >= self.fail_after:
            return self._err("general_unknown", 500)
        self.files[fid] = self.files.get(fid, b"") + part
        self.meta[fid] = {"$id": fid, "sizeOriginal": total, "chunksTotal": -(-total // appwrite.CHUNK), "chunksUploaded": start // appwrite.CHUNK + 1}
        return web.json_response(self.meta[fid], status=201)

    async def get(self, req):
        data = self.files.get(req.match_info["f"])
        return web.Response(body=data) if data is not None else self._err("storage_file_not_found", 404)

    async def drop(self, req):
        self.files.pop(req.match_info["f"], None)
        self.meta.pop(req.match_info["f"], None)
        return web.Response(status=204)


@pytest.fixture
async def server(aiohttp_server, socket_enabled):
    s = Server()
    s.url = str((await aiohttp_server(s.app())).make_url("/v1"))
    return s


async def _brain(hass, server, tmp_path, **opts):
    hass.config.config_dir = str(tmp_path)
    brain = await _setup(hass, appwrite_url=server.url, appwrite_project="home1", appwrite_api_key=KEY, appwrite_backup=True, **opts)
    hour = int(dt_util.utcnow().timestamp()) // 3600 * 3600
    brain.history.rows = {hour - n * 3600: [hour - n * 3600, 1.0, 0.5, 0.0, 0.2, 60.0, 11.11, 3.0] for n in range(1, 30)}
    return brain


async def test_a_copy_goes_out_whole_private_and_without_keys(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    brain.remember("Bins go out Tuesday", "fact")
    out = await brain.appwrite.send()
    assert out["copy"]["kept"] == 1 and out["copy_error"] == "" and server.bucket["$permissions"] == []
    (data,) = server.files.values()
    copy = zipfile.ZipFile(BytesIO(data))
    assert sorted(copy.namelist()) == ["hearth.db", "hearth.json"] and b"Bins go out" in copy.read("hearth.json")
    assert all(KEY.encode() not in copy.read(n) for n in copy.namelist())


async def test_large_copies_go_in_pieces_and_a_broken_one_is_removed(hass: HomeAssistant, server, tmp_path):
    big = tmp_path / "big.zip"
    big.write_bytes(bytes(range(256)) * 50_000)          # 12.8 MB: three pieces
    opts = {"appwrite_url": server.url, "appwrite_project": "home1", "appwrite_api_key": KEY}
    client = appwrite.Client(hass, opts)
    await client.ensure_bucket()
    assert await client.upload("hearth-20261225-010203", big) == 12_800_000
    back = tmp_path / "back.zip"
    await client.download("hearth-20261225-010203", back)
    assert back.read_bytes() == big.read_bytes()
    server.fail_after = appwrite.CHUNK
    with pytest.raises(appwrite.Fault):
        await client.upload("hearth-20261225-020304", big)
    assert list(server.files) == ["hearth-20261225-010203"]


async def test_only_the_oldest_of_hearths_own_copies_are_dropped(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    for name in [f"hearth-202601{d:02d}-030000" for d in range(1, 15)] + ["holiday-photos"]:
        server.files[name], server.meta[name] = b"x", {"$id": name, "sizeOriginal": 1, "chunksTotal": 1, "chunksUploaded": 1}
    await brain.appwrite.send()
    assert "hearth-20260101-030000" not in server.files and "hearth-20260102-030000" in server.files and "holiday-photos" in server.files


async def test_an_open_bucket_is_refused_and_a_missing_permission_is_named(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    server.bucket = {"$id": appwrite.BUCKET, "$permissions": ['read("any")']}
    with pytest.raises(appwrite.Fault, match="open to other people"):
        await brain.appwrite.send()
    assert not server.files
    server.bucket["$permissions"], server.deny = [], "files.write"
    with pytest.raises(appwrite.Fault, match="files.write"):
        await brain.appwrite.send()
    assert "files.write" in brain.appwrite.status()["copy_error"]


async def test_the_hourly_look_sends_one_copy_a_day_and_only_when_on(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    await brain.appwrite._hourly(dt_util.utcnow())
    await brain.appwrite._hourly(dt_util.utcnow())
    assert len(server.files) == 1
    brain.opts["appwrite_backup"], brain.appwrite.copy = False, {}
    await brain.appwrite._hourly(dt_util.utcnow())
    assert len(server.files) == 1


async def test_a_new_machine_gets_everything_back(hass: HomeAssistant, server, tmp_path):
    old = await _brain(hass, server, tmp_path, rate_shoulder=11.11, battery_name="NeoESS")
    old.remember("Bins go out Tuesday", "fact")
    hours = dict(old.history.rows)
    await old.appwrite.send()
    assert await hass.config_entries.async_remove(old.entry.entry_id)
    for f in (tmp_path / "db").glob("**/hearth.db"):
        f.unlink()
    new = await _brain(hass, server, tmp_path, rate_shoulder=15.0)
    new.history.rows = {}
    newest = await new.appwrite.newest()
    assert "Restored" in await new.appwrite.restore(newest["id"])
    await hass.async_block_till_done()
    brain = hass.data[DOMAIN][new.entry.entry_id]
    assert [m.text for m in brain.book.items] == ["Bins go out Tuesday"]
    assert brain.entry.options["rate_shoulder"] == 11.11 and brain.entry.options["battery_name"] == "NeoESS"
    assert brain.entry.options["appwrite_api_key"] == KEY and set(hours) <= set(brain.history.rows)
    assert await brain.database.sync(everything=True) and brain.database.status()["off"] == []
    assert list((tmp_path / "hearth_backups").glob("hearth-*.json"))  # the way back


async def test_a_damaged_copy_changes_nothing(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    brain.remember("Keep me", "fact")
    options = dict(brain.entry.options)
    for n, data in enumerate((b"not a zip", _zip({"evil.txt": b"x"}), _zip({"hearth.json": b"{}", "hearth.db": b"x"}),
                              _zip({"hearth.json": b'{"data": {}, "options": {}}', "hearth.db": b"junk" * 500}))):
        name = f"hearth-20261225-00000{n}"
        server.files[name] = data
        with pytest.raises(appwrite.Fault):
            await brain.appwrite.restore(name)
    with pytest.raises(appwrite.Fault):
        await brain.appwrite.restore("../../x")
    assert [m.text for m in brain.book.items] == ["Keep me"] and dict(brain.entry.options) == options


def _zip(files):
    out = BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, data in files.items():
            z.writestr(name, data)
    return out.getvalue()


async def test_days_without_a_copy_are_reported(hass: HomeAssistant, server, tmp_path):
    brain = await _brain(hass, server, tmp_path)
    brain.appwrite.copy = {"at": (dt_util.utcnow() - timedelta(days=4)).isoformat()}
    brain.appwrite.copy_error = "No answer in time."
    await brain.repair.scan()
    assert brain.repair.items["appwrite_copy"]["text"] == "No answer in time."
