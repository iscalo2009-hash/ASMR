$ErrorActionPreference = 'Stop'
$target = 'public/models/gpu'
New-Item -ItemType Directory -Force $target | Out-Null
$pkg = npm pack onnxruntime-web@1.22.0 --silent
if ($LASTEXITCODE -ne 0) { throw 'ORT download failed' }
$pkg = ($pkg | Select-Object -Last 1).Trim()
try {
  tar -xf $pkg -C $target --strip-components=2 package/dist/ort.webgpu.min.mjs package/dist/ort-wasm-simd-threaded.jsep.mjs package/dist/ort-wasm-simd-threaded.jsep.wasm
  if ($LASTEXITCODE -ne 0) { throw 'ORT extraction failed' }
  $entries = @(tar -tf $pkg)
  if ($LASTEXITCODE -ne 0) { throw 'ORT archive listing failed' }
  $license = @($entries | Where-Object { $_ -like 'package/LICENSE*' -and !$_.EndsWith('/') })
  if ($license.Count -gt 0) {
    tar -xf $pkg -C $target --strip-components=1 $license[0]
    if ($LASTEXITCODE -ne 0) { throw 'ORT license extraction failed' }
  } else {
    curl.exe --fail --location --retry 3 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE' -o "$target/LICENSE-ORT.txt"
    if ($LASTEXITCODE -ne 0) { throw 'ORT license download failed' }
  }
  $notices = @($entries | Where-Object { $_ -like 'package/ThirdPartyNotices*' -and !$_.EndsWith('/') })
  if ($notices.Count -gt 0) {
    tar -xf $pkg -C $target --strip-components=1 $notices[0]
    if ($LASTEXITCODE -ne 0) { throw 'ORT notices extraction failed' }
  } else {
    curl.exe --fail --location --retry 3 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/ThirdPartyNotices.txt' -o "$target/ThirdPartyNotices.txt"
    if ($LASTEXITCODE -ne 0) { throw 'ORT notices download failed' }
  }
} finally { Remove-Item $pkg -ErrorAction SilentlyContinue }
curl.exe --fail --location --retry 3 'https://huggingface.co/kimtos-labs/denoiser-dfn3/resolve/main/denoiser_model.onnx' -o "$target/denoiser_model.onnx"
if ($LASTEXITCODE -ne 0) { throw 'ONNX download failed' }
if ((Get-FileHash "$target/denoiser_model.onnx").Hash -ne 'FE5EB64FA2E4154C83F8E4935E82871C850C154387EE892E0AB65FE179E7D8C9') { throw 'ONNX hash mismatch' }
if (Test-Path public/models/LICENSE-DeepFilterNet.txt) { Copy-Item public/models/LICENSE-DeepFilterNet.txt "$target/LICENSE-DeepFilterNet.txt" }
@'
ONNX Runtime Web 1.22.0: https://github.com/microsoft/onnxruntime (MIT).
Model: DeepFilterNet3, Hendrik Schroeter et al., MIT OR Apache-2.0.
Stateful conversion: https://github.com/grazder/DeepFilterNet (torchDF).
Pinned binary mirror: https://huggingface.co/kimtos-labs/denoiser-dfn3 (Apache-2.0).
Experimental; must pass runtime CPU comparison.
'@ | Set-Content "$target/NOTICE.txt"
