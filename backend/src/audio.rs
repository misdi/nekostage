//! Audio decoding and beat analysis.
//!
//! Decodes any common audio file to mono, then runs a short-time FFT and looks for
//! sudden energy rises (onsets) in a few frequency bands:
//!   kick  : 30–150 Hz        snare : 1–4 kHz (with 150–300 Hz body)
//!   hat   : 6–16 kHz         crash : very loud, long high-band hits
//! plus a smooth "activity" envelope (300 Hz–3 kHz) used for the singer and the other players.

use rustfft::{num_complex::Complex, FftPlanner};
use serde::Serialize;
use std::fs::File;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

pub struct Decoded {
    pub rate: u32,
    pub mono: Vec<f32>,
}

pub fn decode(path: &Path) -> Result<Decoded, String> {
    let file = File::open(path).map_err(|e| format!("open: {e}"))?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| format!("format not supported: {e}"))?;
    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or("no audio track")?;
    let track_id = track.id;
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| format!("codec: {e}"))?;
    let mut rate = track.codec_params.sample_rate.unwrap_or(44100);
    let mut mono = Vec::new();
    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymError::IoError(_)) => break,
            Err(SymError::ResetRequired) => break,
            Err(e) => return Err(format!("read: {e}")),
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymError::DecodeError(_)) => continue,
            Err(e) => return Err(format!("decode: {e}")),
        };
        let spec = *decoded.spec();
        rate = spec.rate;
        let ch = spec.channels.count().max(1);
        let mut buf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
        buf.copy_interleaved_ref(decoded);
        for frame in buf.samples().chunks(ch) {
            mono.push(frame.iter().sum::<f32>() / ch as f32);
        }
    }
    if mono.is_empty() {
        return Err("file has no samples".into());
    }
    Ok(Decoded { rate, mono })
}

#[derive(Serialize, Default)]
pub struct Analysis {
    pub duration: f64,
    pub bpm: f64,
    /// onset times in seconds
    pub kick: Vec<f64>,
    pub snare: Vec<f64>,
    pub hat: Vec<f64>,
    pub crash: Vec<f64>,
    /// generic onsets over the whole spectrum (used to drive strumming / key presses)
    pub hits: Vec<f64>,
    /// activity envelope 0..1, sampled every `env_dt` seconds
    pub env: Vec<f32>,
    pub env_dt: f64,
    /// waveform peaks 0..1 for the timeline
    pub wave: Vec<f32>,
}

const N: usize = 1024;
const HOP: usize = 512;

pub fn analyze(d: &Decoded) -> Analysis {
    let sr = d.rate as f64;
    let x = &d.mono;
    let frames = if x.len() > N { (x.len() - N) / HOP + 1 } else { 1 };
    let fdt = HOP as f64 / sr;
    let bin = |hz: f64| ((hz / sr * N as f64).round() as usize).clamp(1, N / 2 - 1);
    let bands = [
        (bin(30.0), bin(150.0)),   // 0 kick
        (bin(1000.0), bin(4000.0)), // 1 snare (crack)
        (bin(6000.0), bin(16000.0)), // 2 hat
        (bin(300.0), bin(3000.0)), // 3 activity / voice
        (bin(150.0), bin(300.0)),  // 4 snare body
        (bin(30.0), bin(16000.0)), // 5 full
    ];
    let window: Vec<f32> = (0..N)
        .map(|i| 0.5 - 0.5 * (2.0 * std::f32::consts::PI * i as f32 / N as f32).cos())
        .collect();
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(N);
    let mut buf = vec![Complex::new(0.0f32, 0.0); N];
    let mut energy = vec![vec![0f32; frames]; bands.len()];
    for f in 0..frames {
        let s = f * HOP;
        for i in 0..N {
            let v = x.get(s + i).copied().unwrap_or(0.0);
            buf[i] = Complex::new(v * window[i], 0.0);
        }
        fft.process(&mut buf);
        for (b, &(lo, hi)) in bands.iter().enumerate() {
            let mut e = 0f32;
            for k in lo..=hi {
                e += buf[k].norm_sqr();
            }
            energy[b][f] = (1.0 + e / (hi - lo + 1) as f32 * 1000.0).ln();
        }
    }
    // spectral flux per band: positive change of log energy
    let flux = |e: &Vec<f32>| -> Vec<f32> {
        let mut o = vec![0f32; e.len()];
        for i in 1..e.len() {
            o[i] = (e[i] - e[i - 1]).max(0.0);
        }
        o
    };
    let fk = flux(&energy[0]);
    let fh = flux(&energy[2]);
    // snare: crack band rising clearly more than the hi-hat band and the kick band at the same moment
    let fs: Vec<f32> = flux(&energy[1])
        .iter()
        .zip(flux(&energy[4]).iter())
        .enumerate()
        .map(|(i, (a, b))| (a + 0.5 * b - 0.8 * fh[i] - 0.5 * fk[i]).max(0.0))
        .collect();
    let ff = flux(&energy[5]);

    let kick = peaks(&fk, fdt, 0.12, 1.6, 0.08);
    let snare = peaks(&fs, fdt, 0.12, 1.7, 0.08);
    let hat = peaks(&fh, fdt, 0.07, 1.5, 0.05);
    let hits = peaks(&ff, fdt, 0.09, 1.5, 0.05);
    // crash: a very strong high-band jump that stays loud afterwards
    let mut crash = Vec::new();
    let he = &energy[2];
    let med = median(he);
    let mut last = -10.0;
    let p90 = percentile(he, 0.9);
    for &t in &hat {
        let i = (t / fdt) as usize;
        // a crash keeps ringing: the high band must stay loud from 0.3 s to 1.0 s after the hit
        let (a0, a1) = ((i + (0.3 / fdt) as usize).min(he.len()), (i + (1.0 / fdt) as usize).min(he.len()));
        if a1 <= a0 {
            continue;
        }
        let tail = he[a0..a1].iter().cloned().fold(f32::MAX, f32::min);
        if he[i] >= p90 && tail > med + 0.5 * (p90 - med) && t - last > 2.0 {
            // land on the loudest frame just after the trigger (the trigger can be the hat right before)
            let j = (i..(i + (0.3 / fdt) as usize).min(he.len())).max_by(|&a, &b| he[a].partial_cmp(&he[b]).unwrap()).unwrap_or(i);
            let tc = j as f64 * fdt;
            crash.push(tc);
            last = tc;
        }
    }
    // activity envelope at 20 Hz, normalised to 0..1 between the quiet and loud parts
    let env_dt = 0.05;
    let n_env = ((frames as f64 * fdt) / env_dt).ceil() as usize;
    let act = &energy[3];
    let mut env: Vec<f32> = (0..n_env)
        .map(|k| {
            let a = ((k as f64 * env_dt) / fdt) as usize;
            let b = (((k + 1) as f64 * env_dt) / fdt) as usize;
            let b = b.min(act.len()).max(a + 1).min(act.len());
            if a >= act.len() {
                0.0
            } else {
                act[a..b].iter().sum::<f32>() / (b - a) as f32
            }
        })
        .collect();
    let lo = percentile(&env, 0.1);
    let hi = percentile(&env, 0.97);
    for v in env.iter_mut() {
        *v = ((*v - lo) / (hi - lo).max(1e-3)).clamp(0.0, 1.0);
    }
    // waveform peaks
    let buckets = 1200usize;
    let per = (x.len() / buckets).max(1);
    let mut wave: Vec<f32> = x.chunks(per).map(|c| c.iter().fold(0f32, |m, v| m.max(v.abs()))).collect();
    let wmax = wave.iter().cloned().fold(1e-6, f32::max);
    for v in wave.iter_mut() {
        *v /= wmax;
    }
    Analysis {
        duration: x.len() as f64 / sr,
        bpm: tempo(&ff, fdt),
        kick,
        snare,
        hat,
        crash,
        hits,
        env,
        env_dt,
        wave,
    }
}

/// Adaptive-threshold peak picking: a frame is an onset when it is the local maximum,
/// above `k` times the local mean plus a floor, and at least `gap` seconds after the last one.
fn peaks(f: &[f32], fdt: f64, gap: f64, k: f32, floor_frac: f32) -> Vec<f64> {
    let w = (0.35 / fdt) as usize;
    let gmax = f.iter().cloned().fold(0f32, f32::max);
    let floor = gmax * floor_frac;
    let mut out = Vec::new();
    let mut last = -10.0f64;
    // running sum for the local mean
    let mut pre = vec![0f64; f.len() + 1];
    for i in 0..f.len() {
        pre[i + 1] = pre[i] + f[i] as f64;
    }
    for i in 1..f.len().saturating_sub(1) {
        let a = i.saturating_sub(w);
        let b = (i + w).min(f.len());
        let mean = ((pre[b] - pre[a]) / (b - a) as f64) as f32;
        let v = f[i];
        if v > f[i - 1] && v >= f[i + 1] && v > mean * k && v > floor {
            let t = i as f64 * fdt;
            if t - last >= gap {
                out.push(t);
                last = t;
            }
        }
    }
    out
}

/// Tempo from the autocorrelation of the onset envelope, 70–180 BPM.
fn tempo(f: &[f32], fdt: f64) -> f64 {
    if f.len() < 64 {
        return 120.0;
    }
    let mean = f.iter().sum::<f32>() / f.len() as f32;
    let x: Vec<f32> = f.iter().map(|v| v - mean).collect();
    let lag = |bpm: f64| 60.0 / bpm / fdt;
    let (lo, hi) = (lag(180.0) as usize, lag(70.0) as usize + 1);
    let mut best = (0usize, f32::MIN);
    for l in lo..=hi.min(x.len() - 1) {
        let mut s = 0f32;
        for i in 0..x.len() - l {
            s += x[i] * x[i + l];
        }
        // prefer the faster of near-equal candidates a little less than the true peak
        if s > best.1 {
            best = (l, s);
        }
    }
    if best.0 == 0 {
        return 120.0;
    }
    let bpm = 60.0 / (best.0 as f64 * fdt);
    (bpm * 10.0).round() / 10.0
}

fn median(v: &[f32]) -> f32 {
    percentile(v, 0.5)
}
fn percentile(v: &[f32], p: f64) -> f32 {
    if v.is_empty() {
        return 0.0;
    }
    let mut s = v.to_vec();
    s.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    s[((s.len() - 1) as f64 * p) as usize]
}
