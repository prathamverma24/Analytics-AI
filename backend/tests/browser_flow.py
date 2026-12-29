"""Run against a disposable local instance. Set BROWSER_CHANNEL=chromium for CI."""

import os
from uuid import uuid4

from playwright.sync_api import sync_playwright, expect


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel=os.getenv("BROWSER_CHANNEL", "msedge"), headless=True
        )
        page = browser.new_page(viewport={"width": 1440, "height": 980})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(20000)

        def click(name):
            page.get_by_role("button", name=name, exact=True).first.click()

        def check_width():
            assert page.evaluate(
                "document.documentElement.scrollWidth <= window.innerWidth"
            )

        page.goto(os.getenv("TEST_BASE_URL", "http://127.0.0.1:8765"))
        click("Explore demo")
        page.get_by_label("Preview period").select_option("30")
        page.get_by_text("Customers", exact=True).first.click()
        expect(page.get_by_text("Customers over time")).to_be_visible()
        click("Ask AI")
        click("Revenue by region")
        expect(page.get_by_text("View SQL and parameters")).to_be_visible()
        click("Close")
        click("Start analyzing")
        page.get_by_label("Email", exact=True).fill(uuid4().hex + "@example.test")
        page.get_by_label("Password", exact=True).fill(uuid4().hex)
        click("Create account")
        page.get_by_role("button", name="Load synthetic retail data").click()
        expect(page.get_by_role("heading", name="Revenue over time")).to_be_visible(
            timeout=30000
        )
        assert page.locator(".content").bounding_box()["width"] > 900
        click("AI Analyst")
        page.get_by_placeholder("Ask a question about your dataset").fill(
            "Compare Delhi and Mumbai sales"
        )
        click("Ask analyst")
        expect(page.get_by_text("View SQL and parameters")).to_be_visible()
        expect(page.locator("tbody tr")).to_have_count(2)
        click("Data Cleaning")
        click("Apply")
        expect(page.get_by_text("Quality changed from", exact=False)).to_be_visible()
        click("Undo last change")
        expect(page.get_by_text("Previous dataset restored.")).to_be_visible()
        click("Predictive Analytics")
        click("Compare models")
        expect(page.get_by_text("Chronological validation")).to_be_visible(
            timeout=60000
        )
        click("Anomaly Detection")
        page.get_by_label("Scope", exact=True).select_option("Monthly change")
        click("Find anomalies")
        expect(page.get_by_text("flagged records", exact=False)).to_be_visible()
        click("Dashboards")
        page.get_by_label("Visualization").select_option("Geography")
        expect(page.locator(".mapPlot circle")).to_have_count(7)
        click("World view")
        page.get_by_label("Visualization").select_option("Donut")
        click("Save chart")
        expect(page.get_by_role("button", name="Configuration saved")).to_be_visible()
        click("Filters")
        page.get_by_label("Category", exact=True).select_option("City")
        page.get_by_placeholder("Exact match").fill("Delhi")
        expect(page.get_by_text("Delhi leads", exact=False)).to_be_visible()
        click("Save view")
        click("Reports")
        with page.expect_download(timeout=45000) as export:
            page.get_by_role("link", name="Download PDF").click()
        assert export.value.path().read_bytes().startswith(b"%PDF")
        click("Switch theme")
        page.set_viewport_size({"width": 390, "height": 844})
        check_width()
        click("Toggle sidebar")
        click("Datasets")
        raw = b"city,units\n" + (b"A" * 100 + b",2\n") * 105000
        page.get_by_label("Upload dataset").set_input_files(
            {"name": "wide.csv", "mimeType": "text/csv", "buffer": raw}
        )
        expect(page.get_by_text("of 1,05,000", exact=False)).to_be_visible(
            timeout=60000
        )
        check_width()
        click("Toggle sidebar")
        click("Settings")
        click("Sign out")
        expect(page.get_by_text("Welcome back")).to_be_visible()
        assert not errors, errors
        browser.close()
        print(
            "Passed demo, registration, overview, chat, cleaning, forecast, anomalies, map, filters, export, theme, mobile upload and logout."
        )


if __name__ == "__main__":
    run()
