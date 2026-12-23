# Connecting an AI

The assistant and workbook import run on the AI you choose. It can run on this computer, with no account and no internet, or on an online account you already have. Without one, the rest of the app works and the assistant stays off.

## Run a model on this computer

1. Install Ollama 0.40.22 or newer from https://ollama.com/download and open it.
2. In Ollama, download a model that supports tools. This is the only step that needs the internet.
3. In Tricia, open Connect your AI and choose Run a model on this computer. Tricia finds Ollama by itself.
4. Choose Use Ollama.

What you ask and the records it needs stay on this computer. Keep Ollama open while you use the assistant. A model on this computer is slower and less accurate than a large online one, so check its answers.

## Connect an online account

- Sign in with ChatGPT uses the ChatGPT plan you already have.
- I have an API key uses an account you pay for with an AI company.

You can skip this step and connect later.

## Change the connection later

Open Settings, then Assistant, to switch to another AI or to reopen the welcome steps. The full inference set-up is under Advanced.

## What is sent

With a model on this computer, nothing is sent to an AI company.

With an online account, your request and the part of your app it needs go to the AI provider you chose when you ask the assistant something. For an import, only the workbook's structure, formulas and a few sample rows are sent, not the whole file.

Tricia does not switch from a model on this computer to an online one by itself.

## If the assistant is off or an import is unavailable

No AI is connected, or the connection stopped working. If you use Ollama, check that it is open. Otherwise connect or reconnect as above. If an import names an engine that failed, check that engine's connection in Assistant settings and try again.
