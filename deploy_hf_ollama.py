"""Deploy the Mog1 Cloud Ollama server as a 24/7 Hugging Face Docker Space."""

import argparse
import json
import os
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DEFAULT_REPO = "Aquaholograph2014/mog1-ollama"

SPACE_README = """---
title: Mog1 Cloud Ollama
emoji: ⚡
colorFrom: red
colorTo: orange
sdk: docker
app_port: 7860
pinned: false
license: mit
---

# ⚡ Mog1 Cloud Ollama

Always-on Docker Ollama endpoint serving the Mog1 AI model suite (`mog1-chat`, `mog1-smart`, `mog1-exact`, `mog1-free`, `mog1-qwen-0.5b`, `mog1-qwen-1.8b`, `mog1-vslm`) with `OLLAMA_ORIGINS=*` enabled for the Mog1 web & mobile PWA.
"""


def build_space_url(repo_id: str) -> str:
    owner, name = repo_id.split("/", 1)
    slug = f"{owner}-{name}".lower().replace("_", "-")
    return f"https://{slug}.hf.space"


def deploy(repo_id: str, token: str, set_tunnel: bool) -> None:
    try:
        from huggingface_hub import HfApi, create_repo, login
    except ImportError:
        print("Missing dependency: run `pip install huggingface_hub` first.")
        sys.exit(1)

    if not token:
        print("HF_TOKEN is not set. Create a Write token at https://huggingface.co/settings/tokens and run:")
        print('  $env:HF_TOKEN = "hf_..."')
        print(f"  python deploy_hf_ollama.py --repo {repo_id} --set-tunnel")
        sys.exit(1)

    login(token=token)
    api = HfApi(token=token)

    print(f"Ensuring Docker Space '{repo_id}' exists...", flush=True)
    create_repo(
        repo_id=repo_id,
        token=token,
        repo_type="space",
        space_sdk="docker",
        exist_ok=True,
    )

    root = Path(__file__).resolve().parent
    readme_tmp = root / "cloud_ollama" / "SPACE_README.md"
    readme_tmp.write_text(SPACE_README, encoding="utf-8")

    uploads = [
        (readme_tmp, "README.md"),
        (root / "cloud_ollama" / "Dockerfile", "Dockerfile"),
        (root / "cloud_ollama" / "entrypoint.sh", "cloud_ollama/entrypoint.sh"),
    ]

    for local_path, repo_path in uploads:
        print(f"Uploading {repo_path}...", flush=True)
        api.upload_file(
            path_or_fileobj=str(local_path),
            path_in_repo=repo_path,
            repo_id=repo_id,
            repo_type="space",
            token=token,
        )

    print("Uploading ollama/ Modelfiles and mog1-vslm.gguf...", flush=True)
    api.upload_folder(
        folder_path=str(root / "ollama"),
        path_in_repo="ollama",
        repo_id=repo_id,
        repo_type="space",
        token=token,
    )

    space_url = build_space_url(repo_id)
    print(f"\nDeployed! Space page: https://huggingface.co/spaces/{repo_id}")
    print(f"Cloud Ollama Endpoint: {space_url}")

    if set_tunnel:
        cfg_path = root / "tunnel_config.json"
        cfg_path.write_text(json.dumps({"ollamaUrl": space_url}, indent=2) + "\n", encoding="utf-8")
        print(f"Updated {cfg_path.name} -> {space_url}")
        print("Run `git add tunnel_config.json && git commit -m \"Use Cloud Ollama endpoint\" && git push` to update GitHub Pages.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Deploy Mog1 Ollama models to a 24/7 Hugging Face Docker Space.")
    parser.add_argument("--repo", default=DEFAULT_REPO, help=f"HF Space repo id (default: {DEFAULT_REPO})")
    parser.add_argument("--token", default=os.getenv("HF_TOKEN", ""), help="Hugging Face Write token (or set HF_TOKEN env)")
    parser.add_argument("--set-tunnel", action="store_true", help="Write the Space URL into tunnel_config.json")
    args = parser.parse_args()
    deploy(args.repo, args.token, args.set_tunnel)


if __name__ == "__main__":
    main()
