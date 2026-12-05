$ErrorActionPreference = 'Stop'
$dir = 'public/sounds/rain'
New-Item -ItemType Directory -Force $dir | Out-Null
$items = @(
  @{id='rain-window-real';file='window.ogg';name='Lluvia real en ventana';duration=81.65;author='Cori Samuel';source='https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg';url='https://upload.wikimedia.org/wikipedia/commons/4/41/Rain_against_the_window.ogg';sha='9d37ead83781913c95c026559a9ea3490c765d72'},
  @{id='rain-shower-real';file='shower.ogg';name='Lluvia real intensa';duration=44.95;author='Ezwa';source='https://commons.wikimedia.org/wiki/File:Rain_(1).ogg';url='https://upload.wikimedia.org/wikipedia/commons/0/0e/Rain_%281%29.ogg';sha='893284b4d41ea06c68133e46f12af29b506ea640'}
)
$result = @()
foreach ($item in $items) {
  $path = Join-Path $dir $item.file
  curl.exe --fail --location --retry 3 --max-time 120 -A 'ASMR-Creator-build/1.0.2 (github.com/iscalo2009-hash/ASMR)' $item.url -o $path
  if ($LASTEXITCODE -ne 0 -or !(Test-Path $path)) { throw "Rain download failed: $($item.id)" }
  if ((Get-FileHash $path -Algorithm SHA1).Hash.ToLowerInvariant() -ne $item.sha) { throw "Rain checksum mismatch: $($item.id)" }
  $result += @{id=$item.id;file=$item.file;name=$item.name;duration=$item.duration;author=$item.author;source=$item.source;category='Lluvia';license='Public domain';origin='Grabación real de lluvia';loop=$true;ambience=$true}
}
ConvertTo-Json -InputObject @($result) -Depth 5 | Set-Content -Encoding utf8 "$dir/manifest.json"
$result | ForEach-Object { "$($_.name) - $($_.author) - $($_.source) - Public domain" } | Set-Content -Encoding utf8 "$dir/NOTICE.txt"
