"""
Export Mog1 PyTorch VSLM checkpoint (model.py) to GGUF v3 format for Ollama / llama.cpp.
Zero external GGUF dependencies required (uses only torch, numpy, struct).
"""

import os
import sys
import struct
import argparse
import numpy as np
import torch

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# GGUF Constants
GGUF_MAGIC = 0x46554747  # "GGUF" in little-endian
GGUF_VERSION = 3
GGUF_DEFAULT_ALIGNMENT = 32

# GGUF Value Types
GGUF_TYPE_UINT32 = 4
GGUF_TYPE_INT32 = 5
GGUF_TYPE_FLOAT32 = 6
GGUF_TYPE_BOOL = 7
GGUF_TYPE_STRING = 8
GGUF_TYPE_ARRAY = 9

# GGML Tensor Types
GGML_TYPE_F32 = 0
GGML_TYPE_F16 = 1

SPECIAL_TOKENS = {
    "<|pad|>",
    "<|unk|>",
    "<|bos|>",
    "<|eos|>",
    "<|im_start|>",
    "<|im_end|>",
}

CHATML_TEMPLATE = (
    "{% for message in messages %}"
    "{{ '<|im_start|>' + message['role'] + '\n' + message['content'] + '<|im_end|>\n' }}"
    "{% endfor %}"
    "{% if add_generation_prompt %}{{ '<|im_start|>assistant\n' }}{% endif %}"
)


def _pack_string(s: str) -> bytes:
    b = s.encode("utf-8")
    return struct.pack("<Q", len(b)) + b


def _pack_kv_string(key: str, val: str) -> bytes:
    return _pack_string(key) + struct.pack("<I", GGUF_TYPE_STRING) + _pack_string(val)


def _pack_kv_uint32(key: str, val: int) -> bytes:
    return _pack_string(key) + struct.pack("<II", GGUF_TYPE_UINT32, val)


def _pack_kv_float32(key: str, val: float) -> bytes:
    return _pack_string(key) + struct.pack("<If", GGUF_TYPE_FLOAT32, val)


def _pack_kv_bool(key: str, val: bool) -> bytes:
    return _pack_string(key) + struct.pack("<IB", GGUF_TYPE_BOOL, 1 if val else 0)


def _pack_kv_array_str(key: str, vals: list) -> bytes:
    out = bytearray()
    out += _pack_string(key)
    out += struct.pack("<IIQ", GGUF_TYPE_ARRAY, GGUF_TYPE_STRING, len(vals))
    for v in vals:
        out += _pack_string(str(v))
    return bytes(out)


def _pack_kv_array_float32(key: str, vals: list) -> bytes:
    out = bytearray()
    out += _pack_string(key)
    out += struct.pack("<IIQ", GGUF_TYPE_ARRAY, GGUF_TYPE_FLOAT32, len(vals))
    out += struct.pack(f"<{len(vals)}f", *vals)
    return bytes(out)


def _pack_kv_array_int32(key: str, vals: list) -> bytes:
    out = bytearray()
    out += _pack_string(key)
    out += struct.pack("<IIQ", GGUF_TYPE_ARRAY, GGUF_TYPE_INT32, len(vals))
    out += struct.pack(f"<{len(vals)}i", *vals)
    return bytes(out)


def _align_offset(offset: int, alignment: int = GGUF_DEFAULT_ALIGNMENT) -> int:
    rem = offset % alignment
    return offset if rem == 0 else offset + (alignment - rem)


def export_mog1_to_gguf(checkpoint_path: str, output_path: str, use_f16: bool = True):
    if not os.path.exists(checkpoint_path):
        raise FileNotFoundError(f"Checkpoint not found: {checkpoint_path}")

    print(f"Loading PyTorch checkpoint: {checkpoint_path}...")
    ckpt = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
    config = ckpt["config"]
    state_dict = ckpt["model_state_dict"]
    itos = ckpt.get("itos", {})
    stoi = ckpt.get("stoi", {})

    vocab_size = config.vocab_size
    n_embd = config.n_embd
    n_head = config.n_head
    n_layer = config.n_layer
    d_ffn = config.d_ffn
    block_size = config.block_size
    rope_theta = getattr(config, "rope_theta", 10000.0)
    head_dim = n_embd // n_head

    # Build ordered vocabulary list (GPT-2 BPE byte-level representation for spaces/newlines)
    tokens = []
    seen_tokens = set()
    for i in range(vocab_size):
        tok = itos.get(i) or itos.get(str(i)) or f"<|tok_{i}|>"
        if tok not in SPECIAL_TOKENS:
            bpe_tok = tok.replace(" ", "\u0120").replace("\n", "\u010a")
            if bpe_tok not in seen_tokens:
                tok = bpe_tok
        seen_tokens.add(tok)
        tokens.append(tok)

    scores = [-float(i) for i in range(vocab_size)]
    token_types = [3 if tok in SPECIAL_TOKENS else 1 for tok in tokens]

    bos_id = stoi.get("<|bos|>", 2)
    eos_id = stoi.get("<|eos|>", 3)
    unk_id = stoi.get("<|unk|>", 1)
    pad_id = stoi.get("<|pad|>", 0)

    # Map Mog1 state_dict keys -> GGUF llama tensor names
    tensor_map = [
        ("tok_embeddings.weight", "token_embd.weight"),
        ("norm.weight", "output_norm.weight"),
    ]
    if "lm_head.weight" in state_dict:
        tensor_map.append(("lm_head.weight", "output.weight"))
    else:
        # Explicit output.weight ensures compatibility across all llama.cpp / Ollama builds
        tensor_map.append(("tok_embeddings.weight", "output.weight"))

    for i in range(n_layer):
        tensor_map.extend([
            (f"blocks.{i}.attn_norm.weight", f"blk.{i}.attn_norm.weight"),
            (f"blocks.{i}.attn.q_proj.weight", f"blk.{i}.attn_q.weight"),
            (f"blocks.{i}.attn.k_proj.weight", f"blk.{i}.attn_k.weight"),
            (f"blocks.{i}.attn.v_proj.weight", f"blk.{i}.attn_v.weight"),
            (f"blocks.{i}.attn.out_proj.weight", f"blk.{i}.attn_output.weight"),
            (f"blocks.{i}.mlp_norm.weight", f"blk.{i}.ffn_norm.weight"),
            (f"blocks.{i}.mlp.w_gate.weight", f"blk.{i}.ffn_gate.weight"),
            (f"blocks.{i}.mlp.w_up.weight", f"blk.{i}.ffn_up.weight"),
            (f"blocks.{i}.mlp.w_down.weight", f"blk.{i}.ffn_down.weight"),
        ])

    tensors = []
    for pt_key, gguf_name in tensor_map:
        if pt_key not in state_dict:
            raise KeyError(f"Expected tensor '{pt_key}' missing from checkpoint.")
        arr = state_dict[pt_key].detach().cpu().float().numpy()
        # Keep 1D norm weights in F32; 2D weights in F16 (if enabled) or F32
        if use_f16 and arr.ndim >= 2:
            arr = arr.astype(np.float16)
            ggml_type = GGML_TYPE_F16
        else:
            arr = arr.astype(np.float32)
            ggml_type = GGML_TYPE_F32
        tensors.append((gguf_name, arr, ggml_type))

    kv_entries = [
        _pack_kv_string("general.architecture", "llama"),
        _pack_kv_string("general.name", "Mog1 VSLM"),
        _pack_kv_uint32("llama.context_length", block_size),
        _pack_kv_uint32("llama.embedding_length", n_embd),
        _pack_kv_uint32("llama.block_count", n_layer),
        _pack_kv_uint32("llama.feed_forward_length", d_ffn),
        _pack_kv_uint32("llama.attention.head_count", n_head),
        _pack_kv_uint32("llama.attention.head_count_kv", n_head),
        _pack_kv_float32("llama.attention.layer_norm_rms_epsilon", 1e-6),
        _pack_kv_uint32("llama.rope.dimension_count", head_dim),
        _pack_kv_float32("llama.rope.freq_base", float(rope_theta)),
        _pack_kv_string("tokenizer.ggml.model", "gpt2"),
        _pack_kv_string("tokenizer.ggml.pre", "default"),
        _pack_kv_array_str("tokenizer.ggml.tokens", tokens),
        _pack_kv_array_str("tokenizer.ggml.merges", []),
        _pack_kv_array_int32("tokenizer.ggml.token_type", token_types),
        _pack_kv_uint32("tokenizer.ggml.bos_token_id", bos_id),
        _pack_kv_uint32("tokenizer.ggml.eos_token_id", eos_id),
        _pack_kv_uint32("tokenizer.ggml.unknown_token_id", unk_id),
        _pack_kv_uint32("tokenizer.ggml.padding_token_id", pad_id),
        _pack_kv_bool("tokenizer.ggml.add_bos_token", False),
        _pack_kv_string("tokenizer.chat_template", CHATML_TEMPLATE),
    ]

    # Build tensor info table
    tensor_infos = bytearray()
    data_offset = 0
    for name, arr, ggml_type in tensors:
        # GGUF stores dimensions in reverse order (ne[0] = innermost / columns)
        dims = list(reversed(arr.shape))
        tensor_infos += _pack_string(name)
        tensor_infos += struct.pack("<I", len(dims))
        for d in dims:
            tensor_infos += struct.pack("<Q", d)
        tensor_infos += struct.pack("<IQ", ggml_type, data_offset)
        nbytes = arr.nbytes
        data_offset = _align_offset(data_offset + nbytes)

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with open(output_path, "wb") as f:
        # Header: magic, version, tensor_count, kv_count
        f.write(struct.pack("<IIQQ", GGUF_MAGIC, GGUF_VERSION, len(tensors), len(kv_entries)))
        for kv in kv_entries:
            f.write(kv)
        f.write(tensor_infos)

        # Pad to alignment before tensor data
        pos = f.tell()
        aligned_pos = _align_offset(pos)
        if aligned_pos > pos:
            f.write(b"\x00" * (aligned_pos - pos))

        # Write tensor payloads
        for _, arr, _ in tensors:
            raw = arr.tobytes(order="C")
            f.write(raw)
            pad = _align_offset(len(raw)) - len(raw)
            if pad > 0:
                f.write(b"\x00" * pad)

    size_mb = os.path.getsize(output_path) / (1024 * 1024)
    print(f"Exported GGUF successfully: {output_path} ({size_mb:.2f} MB, {len(tensors)} tensors)")


def main():
    parser = argparse.ArgumentParser(description="Export Mog1 PyTorch checkpoint to GGUF for Ollama")
    parser.add_argument("--checkpoint", default="vslm_checkpoint_best.pt", help="Input .pt checkpoint path")
    parser.add_argument("--output", default="ollama/mog1-vslm/mog1-vslm.gguf", help="Output .gguf path")
    parser.add_argument("--f32", action="store_true", help="Export all weights in float32 instead of float16")
    args = parser.parse_args()

    export_mog1_to_gguf(args.checkpoint, args.output, use_f16=not args.f32)


if __name__ == "__main__":
    main()
