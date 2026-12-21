# 21/12/2026: فصل صوتَي النقاش (حامد وزارية) إلى مسارين بالطول نفسه، كلّ مسار صامت حين يتكلّم الآخر،
# كما يحتاجه توليد الفيديو بشخصيتين (InfiniteTalk multi، الترتيب "meanwhile").
# الصوتان مختلفان في طبقة الصوت (رجل وامرأة)، فيُفصل كلّ نصف ثانية بحسب متوسّط الطبقة بتجميع إلى مجموعتين.
import sys, numpy as np, soundfile as sf, librosa

src, low_out, high_out = sys.argv[1], sys.argv[2], sys.argv[3]
y, sr = librosa.load(src, sr=16000, mono=True)
hop, win = 160, 8000  # 10ms للطبقة، ونصف ثانية للمقطع
f0 = librosa.yin(y, fmin=70, fmax=400, sr=sr, frame_length=1024, hop_length=hop)
rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=hop)[0]
n = len(y) // win + 1
seg = []
for i in range(n):
    a, b = i * win // hop, (i + 1) * win // hop
    e, f = rms[a:b], f0[a:b]
    voiced = f[(e > np.percentile(rms, 40)) & (f > 70) & (f < 400)]
    seg.append(np.median(voiced) if len(voiced) > 5 else np.nan)
seg = np.array(seg)
v = seg[~np.isnan(seg)]
c1, c2 = np.percentile(v, 25), np.percentile(v, 75)
for _ in range(20):  # تجميع إلى مجموعتين
    lab = np.abs(v - c1) < np.abs(v - c2)
    c1, c2 = v[lab].mean(), v[~lab].mean()
thr = (c1 + c2) / 2
lab = np.where(np.isnan(seg), -1, (seg > thr).astype(int))
# المقطع الصامت يأخذ تصنيف ما قبله، ويُنعَّم التصنيف كي لا يتقطّع الكلام.
for i in range(1, n):
    if lab[i] == -1: lab[i] = lab[i - 1]
lab[lab == -1] = 0
sm = lab.copy()
for i in range(1, n - 1):
    if lab[i - 1] == lab[i + 1] != lab[i]: sm[i] = lab[i - 1]
low, high = np.zeros_like(y), np.zeros_like(y)
for i in range(n):
    a, b = i * win, min((i + 1) * win, len(y))
    (high if sm[i] == 1 else low)[a:b] = y[a:b]
sf.write(low_out, low, sr); sf.write(high_out, high, sr)
# خطّ زمني لمن يتكلّم (للفيديو الصوتي): مقاطع متّصلة، وما قلّ عن ثانية ونصف يُضمّ إلى ما قبله.
if len(sys.argv) > 4:
    import json
    runs = []
    for i in range(n):
        t0, t1, lb = i * win / sr, min((i + 1) * win, len(y)) / sr, int(sm[i])
        if runs and runs[-1][2] == lb: runs[-1][1] = t1
        else: runs.append([t0, t1, lb])
    merged = []
    for r in runs:
        if merged and (r[1] - r[0] < 1.5 or merged[-1][2] == r[2]): merged[-1][1] = r[1]
        else: merged.append(r)
    json.dump({"duration": len(y) / sr, "runs": merged}, open(sys.argv[4], "w"))
    print(f"الخطّ الزمني: {len(merged)} مداخلة")
print(f"الطبقة: {c1:.0f}Hz و{c2:.0f}Hz، نصيب الصوت المرتفع {sm.mean()*100:.0f}% من {n} مقطعاً")
