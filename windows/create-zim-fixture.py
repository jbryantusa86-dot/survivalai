"""Build a genuine small indexed ZIM archive for Windows CI only."""
import base64
import sys
from libzim.writer import Creator, Item, StringProvider, Hint

class Article(Item):
    def __init__(self, path, title, content):
        super().__init__()
        self.path, self.title, self.content = path, title, content
    def get_path(self):
        return self.path
    def get_title(self):
        return self.title
    def get_mimetype(self):
        return "text/html"
    def get_contentprovider(self):
        return StringProvider(self.content)
    def get_hints(self):
        return {Hint.FRONT_ARTICLE: True}

icon = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAADAAAAAwAQMAAABtzGvEAAAAGXRFWHRTb2Z0d2FyZQBB"
    "ZG9iZSBJbWFnZVJlYWR5ccllPAAAAANQTFRFR3BMgvrS0gAAAAF0Uk5TAEDm2GYAAAAN"
    "SURBVBjTY2AYBdQEAAFQAAGn4toWAAAAAElFTkSuQmCC"
)
with Creator(sys.argv[1]).config_indexing(True, "eng") as creator:
    creator.set_mainpath("home")
    creator.add_item(Article("home", "Last Light test home",
        '<html lang="en"><head><title>Last Light test home</title></head><body><h1 id="fixture">Last Light real ZIM fixture</h1><a id="next-article" href="second">Next article</a></body></html>'))
    creator.add_item(Article("second", "Portable reference test",
        '<html lang="en"><head><title>Portable reference test</title></head><body><h1 id="second">Portable reference test</h1><p>Orchard lantern reference marker.</p></body></html>'))
    creator.add_illustration(48, icon)
    for k,v in {"Creator":"Last Light CI","Description":"Local integration test fixture","Name":"lastlight-test","Publisher":"Last Light CI","Title":"Last Light test archive","Language":"eng","Date":"2026-12-15"}.items():
        creator.add_metadata(k,v)
