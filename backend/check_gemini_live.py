
import os
from pathlib import Path
from dotenv import load_dotenv
from google import genai

load_dotenv(Path(__file__).with_name(".env"))

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY not found")

client = genai.Client(api_key=api_key)

print("API Key loaded successfully")

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=(
        "What is a 2N3904 transistor? "
        "Explain its function in three sentences."
    )
)

print("\nGemini response:")
print(response.text)
