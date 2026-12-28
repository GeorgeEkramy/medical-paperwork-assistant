"""The web app served by the API itself, for hosts that give a single container."""

import mimetypes

from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

# The PDF reader's worker: a browser refuses a module of any other type, and not every system knows .mjs.
mimetypes.add_type("text/javascript", ".mjs")


class Site(StaticFiles):
    """Static files where an unknown address opens the app, which then shows its own page."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            # A missing script or API address must stay missing, not come back as a web page.
            missing_on_purpose = path.replace("\\", "/").split("/")[0] in ("api", "assets", "model", "ocr")
            if error.status_code != 404 or missing_on_purpose:
                raise
            return await super().get_response("index.html", scope)
