"""Offline maintenance process. Read one edition per line, return only local coordinates and scores.

Pinned BAAI/bge-small-zh-v1.5, revision 7999e1d3359715c523056ef9478215996d62a620.
Requires a local directory of safetensors and tokenizer files. No network fallback.
"""
import os
os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1')
import hashlib
import json
import sys
from pathlib import Path
import numpy as np
import torch
from transformers import AutoTokenizer, AutoModel

QUERIES = [
    '为了保住最重要的人和东西，她下定决心，必须冒险争取一个机会。',
    '被陷害威胁，逼到无路可走，两个选择都要付出沉重代价。',
    '两人立下约定交换条件，联手做局，暂时结为盟友。',
    '最信任的亲人和同伴为了自己的利益出卖了他，反目成仇。',
    '一直隐瞒的身世、旧事和秘密，留下了线索和证据。',
    '她拿出证据当面对质，揭开当年真相，所有人都误会了他。',
    '他将计就计发动反击，设下圈套引对手入局，扭转了局势。',
    '为了救下对方，他选择牺牲自己，失去权力、名誉和前途。',
    '她终于决定离开，断绝关系，从此不再任人摆布，独立生活。',
    '当初的承诺终于兑现，再次重逢，误会解除，两个人终于走到一起。',
    '多年以后，往事尘埃落定，众人各有归宿，迎来新的生活。',
    '局势再度恶化，意外变故引发更大的危机，新的敌人出现了。',
]


def load(path):
    if hashlib.sha256((path / 'model.safetensors').read_bytes()).hexdigest() != '354763b9b1357bc9c44f62c6be2276321081ed2567773608c0d0785b61d5a026':
        raise ValueError('Encoder checksum mismatch')
    tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
    model = AutoModel.from_pretrained(path, use_safetensors=True, local_files_only=True, trust_remote_code=False).eval()
    if torch.backends.mps.is_available():
        model = model.half().to('mps')

    @torch.inference_mode()
    def encode(texts):
        inputs = tokenizer(texts, padding=True, truncation=False, return_tensors='pt', pad_to_multiple_of=16)
        if inputs.input_ids.size(1) > model.config.max_position_embeddings:
            raise ValueError('Oversize input')
        cls = model(**inputs.to(model.device)).last_hidden_state[:, 0].float().cpu()
        if not torch.isfinite(cls).all() or (cls.norm(dim=1) < 1e-5).any():
            raise ValueError('Invalid embedding')
        return torch.nn.functional.normalize(cls, p=2, dim=1).numpy()
    return encode


def index(encode, queries, chapters):
    # Balanced slices, no truncated tail or mixed chapters. Coordinates are Unicode code points.
    spans = []
    for i, text in enumerate(chapters):
        count = (len(text) + 287) // 288
        for j in range(count):
            spans.append((i, len(text) * j // count, len(text) * (j + 1) // count))
    if not spans:
        raise ValueError('Empty source')
    order = sorted(range(len(spans)), key=lambda n: spans[n][2] - spans[n][1])
    vectors = np.empty((len(order), queries.shape[1]), dtype='float32')
    for pos in range(0, len(order), 64):
        batch = order[pos:pos + 64]
        vectors[batch] = encode([chapters[i][start:end] for i, start, end in map(spans.__getitem__, batch)])
    scores = np.rint(10000 * (vectors @ queries.T)).astype(int)
    # Link each scene to its closest earlier scene in a different chapter. Similarity is not causality.
    previous = np.full(len(spans), -1, dtype=int)
    strength = np.zeros(len(spans), dtype=int)
    chapter_ids = np.array([s[0] for s in spans])
    for pos in range(0, len(spans), 256):
        here = slice(pos, pos + 256)
        limit = np.searchsorted(chapter_ids, chapter_ids[here])
        if not limit[-1]:
            continue
        sim = vectors[here] @ vectors[:limit[-1]].T
        sim[np.arange(sim.shape[1]) >= limit[:, None]] = -2
        best = sim.argmax(axis=1)
        previous[here] = np.where(limit > 0, best, -1)
        strength[here] = np.where(limit > 0, np.rint(10000 * sim.max(axis=1)), 0)
    return np.column_stack([spans, previous, strength, scores]).tolist()


if __name__ == '__main__':
    encoder = load(Path(sys.argv[1]))
    probes = encoder(QUERIES)
    for line in sys.stdin:
        rows = index(encoder, probes, json.loads(line))
        print(json.dumps(rows, separators=(',', ':')), flush=True)
