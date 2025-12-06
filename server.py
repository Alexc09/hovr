# import crawl4ai
import trafilatura as tf
from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
import uvicorn

import time

from dotenv import load_dotenv
from pydantic import BaseModel, Field
from pydantic_ai import Agent


WORKSPACE_PATH = "."
LLM_RETRY_COUNT = 3  # For the content filtering/extraction LLM

load_dotenv(override=True)

app = FastAPI()

# MODEL_NAME = "bedrock:apac.anthropic.claude-3-haiku-20240307-v1:0"
# MODEL_NAME = "gpt-4.1-nano"
MODEL_NAME = "gemini-2.5-flash-lite"

# The min & max length (sentences/points) of the summary
MIN_LENGTH = 3
MAX_LENGTH = 5


class content_extraction_output(BaseModel):
    summary: str = Field(
        ...,
        description=f"Descriptive summary of article, in complete english, in no more than {MAX_LENGTH} sentences and no less than {MIN_LENGTH} sentences.",
    )


class content_extraction_points_output(BaseModel):
    summary: list[str] = Field(
        ...,
        description="A list of points summarizing the article. Each point should and contain a single main idea. Provide up to {MAX_LENGTH} points and no less than {MIN_LENGTH} points.",
    )


# Agent initialization takes time, so we move it outside our function and just init it globally
article_filtering_agent = Agent(MODEL_NAME, retries=LLM_RETRY_COUNT, output_type=content_extraction_output)

article_filtering_pointform_agent = Agent(
    MODEL_NAME, retries=LLM_RETRY_COUNT, output_type=content_extraction_points_output
)


async def _scrape_and_filter_webpage(url: str, point_form: bool) -> str:
    agent = article_filtering_pointform_agent if point_form else article_filtering_agent

    article_filtering_instruction = """
    You are tasked with summarizing the content of a website.

    Begin by extracting the main informational content from the below article markdown, while preserving its original wording and substance completely.
    1. Maintain the exact language and terminology
    2. Keep all technical explanations and examples intact
    3. Preserve the original flow and structure
    4. Remove only clearly irrelevant elements like navigation menus and ads

    Then, you will summarize this article.
    # Article markdown
    {raw_article}
    """.strip()
    scrape_start = time.perf_counter()
    print("Start scraping...")
    result = tf.fetch_url(url)
    content = tf.extract(result, output_format="txt")
    scrape_time = time.perf_counter() - scrape_start
    print(content)

    llm_start = time.perf_counter()
    result = await agent.run(article_filtering_instruction.format(raw_article=content))
    llm_time = time.perf_counter() - llm_start

    summary = result.output.summary
    print(summary)
    print(f"Scraping time taken: {scrape_time}")
    print(f"LLM time taken: {llm_time}")

    if isinstance(summary, list):
        summary = "\n".join(f"• {point}" for point in summary) if point_form else "\n".join(summary)

    return summary


@app.get("/summarize")
async def summarize(
    url: str = Query(..., description="Input string to summarize"),
    point_form: bool = Query(False, description="Return summary in point form"),
):
    # print(f"Point form: {point_form}")
    summary = await _scrape_and_filter_webpage(url, point_form=point_form)
    return JSONResponse(content={"summary": summary})


if __name__ == "__main__":
    uvicorn.run("server:app", host="127.0.0.1", port=3000)
