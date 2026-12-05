package com.zk.asmrenhancer;
import android.app.*;
import android.os.*;
import android.content.*;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.net.Uri;
import android.media.MediaPlayer;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.Locale;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends Activity {
 final int BG=0xff17131e,CARD=0xff2c2334,PINK=0xffe7a6ce,WHITE=0xffeee1ed;
 final ExecutorService worker=Executors.newSingleThreadExecutor();final AtomicBoolean cancel=new AtomicBoolean();AudioIO.Input input;Enhancer.Bank bank;MediaPlayer player;File preview,original,export;boolean busy=false;Uri source;String name="";
 TextView status,stats,position,progressText;ProgressBar progress;LinearLayout root;SeekBar seek,gain,noise,width,motion,near;Spinner mode,format;Button importBtn,previewBtn,abA,abB,exportBtn,cancelBtn,stopBtn;CheckBox natural;
 int previewStart=0;boolean exporting=false;long lastUi=0;
 @Override public void onCreate(Bundle state){super.onCreate(state);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);root=new LinearLayout(this);root.setOrientation(1);root.setPadding(dp(17),dp(16),dp(17),dp(28));root.setBackgroundColor(BG);scroll.addView(root);setContentView(scroll);
  title("ASMR Enhancer");text(root,"RESTAURACIÓN Y BINAURAL · Android",14,PINK);text(root,"Importa una grabación. Escucha con auriculares, compara y exporta. Todo se procesa en tu dispositivo.",14,WHITE);
  LinearLayout inputCard=card("1 · Tu grabación");importBtn=button(inputCard,"Importar audio",()->pick());stats=text(inputCard,"MP3, WAV, AAC, FLAC u otro formato compatible",14,WHITE);
  LinearLayout controls=card("2 · Mejora acústica");mode=new Spinner(this);mode.setAdapter(adapter(new String[]{"Inteligente · movimiento adaptativo","Centrado · sin movimiento","Alternar oídos lentamente","Conservar estéreo original"}));controls.addView(mode);gain=slider(controls,"Nivel objetivo de voz",0,30,18,v->String.format(Locale.US,"%d dBFS",v-45));noise=slider(controls,"Reducción de ruido",0,6,2,v->v+" dB máx.");width=slider(controls,"Amplitud espacial",0,100,80,v->v+"%");motion=slider(controls,"Movimiento automático",0,100,65,v->v+"%");near=slider(controls,"Cercanía KEMAR",0,100,80,v->v+"%");text(controls,"El modo inteligente usa actividad acústica y movimientos suaves; no identifica personas ni genera voces. Reducción suave para preservar susurros.",13,WHITE);
  LinearLayout pc=card("3 · Comparación A/B");position=text(pc,"Inicio: 00:00",14,WHITE);seek=new SeekBar(this);seek.setMax(1);pc.addView(seek);seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar b,int p,boolean u){position.setText("Inicio: "+clock(p));}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});previewBtn=button(pc,"Preparar muestra de 20 segundos",()->renderPreview());LinearLayout row=new LinearLayout(this);pc.addView(row);abA=button(row,"A · Original",()->play(original));abB=button(row,"B · Binaural",()->play(preview));stopBtn=button(pc,"Detener escucha",()->stopPlayer());text(pc,"La comparación conserva el nivel original; no iguala artificialmente el volumen.",12,WHITE);
  LinearLayout ec=card("4 · Exportar");format=new Spinner(this);format.setAdapter(adapter(new String[]{"WAV 16 bits · compatible","WAV 24 bits · edición"}));ec.addView(format);exportBtn=button(ec,"Restaurar y guardar audio completo",()->full());text(ec,"El original no se modifica. Se usa almacenamiento temporal; una toma de 25 minutos puede necesitar varios cientos de MB.",13,WHITE);progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setMax(100);root.addView(progress);progressText=text(root,"",13,PINK);status=text(root,"Preparado",14,WHITE);cancelBtn=button(root,"Cancelar procesamiento",()->cancel.set(true));refresh();
  try{bank=Enhancer.Bank.load(getAssets().open("kemar.bin"));}catch(Exception e){status.setText("Banco acústico no disponible: "+e.getMessage());}refresh();
 }
 int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
 void title(String s){TextView t=text(root,s,30,PINK);t.setTypeface(null,Typeface.BOLD);}
 TextView text(LinearLayout p,String s,int size,int color){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);t.setPadding(0,dp(5),0,dp(5));p.addView(t);return t;}
 LinearLayout card(String label){LinearLayout c=new LinearLayout(this);c.setOrientation(1);GradientDrawable d=new GradientDrawable();d.setColor(CARD);d.setCornerRadius(dp(15));c.setBackground(d);c.setPadding(dp(13),dp(10),dp(13),dp(12));LinearLayout.LayoutParams l=new LinearLayout.LayoutParams(-1,-2);l.topMargin=dp(12);root.addView(c,l);text(c,label,18,PINK).setTypeface(null,Typeface.BOLD);return c;}
 Button button(LinearLayout p,String s,Runnable r){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(WHITE);b.setOnClickListener(v->r.run());p.addView(b,new LinearLayout.LayoutParams(p.getOrientation()==1?-1:0,-2,p.getOrientation()==1?0:1));return b;}
 ArrayAdapter<String> adapter(String[] x){return new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,x);}
 interface Value {String show(int v);}
 SeekBar slider(LinearLayout c,String label,int min,int max,int init,Value value){TextView t=text(c,label+" · "+value.show(init),14,WHITE);SeekBar b=new SeekBar(this);b.setMax(max-min);b.setProgress(init-min);c.addView(b);b.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar v,int p,boolean u){t.setText(label+" · "+value.show(p+min));}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});return b;}
 String clock(long s){return String.format(Locale.US,"%02d:%02d",s/60,s%60);}
 void refresh(){importBtn.setEnabled(!busy);previewBtn.setEnabled(!busy&&input!=null&&bank!=null);exportBtn.setEnabled(!busy&&input!=null&&bank!=null);abA.setEnabled(!busy&&original!=null&&original.isFile());abB.setEnabled(!busy&&preview!=null&&preview.isFile());cancelBtn.setEnabled(busy);}
 void pick(){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("audio/*");i.addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(i,1);}
 @Override protected void onActivityResult(int r,int result,Intent data){super.onActivityResult(r,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;if(r==1)load(data.getData());if(r==2&&export!=null){Uri dest=data.getData();File f=export;begin();worker.execute(()->{try(InputStream in=new FileInputStream(f);OutputStream out=getContentResolver().openOutputStream(dest,"w")){if(out==null)throw new IOException("No se pudo abrir destino");byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1){AudioIO.check(cancel);out.write(b,0,n);}done("Audio guardado correctamente");}catch(Exception e){done("Error guardando: "+e.getMessage());}});}}
 void begin(){stopPlayer();getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);busy=true;cancel.set(false);progress.setProgress(0);refresh();}
 void done(String s){runOnUiThread(()->{if(isFinishing()||isDestroyed())return;busy=false;getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);status.setText(s);refresh();});}
 void tick(String s,int n){long now=SystemClock.elapsedRealtime();if(now-lastUi<150&&n!=100)return;lastUi=now;runOnUiThread(()->{if(!isFinishing()){progress.setProgress(n);progressText.setText(s+" · "+n+"%");}});}
 void clean(File f){if(f!=null)f.delete();}
 void load(Uri uri){begin();source=uri;name="ASMR";try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}catch(Exception ignored){}clean(preview);clean(original);clean(export);preview=original=export=null;if(input!=null)clean(input.raw);input=null;File raw=new File(getCacheDir(),"source.pcm");worker.execute(()->{try{AudioIO.Input a=AudioIO.decode(this,uri,raw,cancel,this::tick);runOnUiThread(()->{input=a;seek.setMax((int)Math.max(1,a.frames/a.rate-1));seek.setProgress(0);stats.setText(name+"\n"+clock(a.frames/a.rate)+" · "+a.rate+" Hz · "+(a.stereo?"Estéreo real":"Mono / doble mono")+"\nRMS "+String.format(Locale.US,"%.1f",a.rms)+" dBFS · pico "+String.format(Locale.US,"%.1f",a.peak)+" dBFS");done("Audio analizado. Prepara una comparación.");});}catch(Exception e){raw.delete();done(e.getMessage());}});}
 Enhancer.Config config(){Enhancer.Config c=new Enhancer.Config();c.target=gain.getProgress()-45;c.noiseDb=noise.getProgress();c.width=width.getProgress()/100.;c.motion=motion.getProgress()/100.;c.near=near.getProgress()/100.;c.mode=mode.getSelectedItemPosition();return c;}
 void renderPreview(){if(input==null||bank==null)return;Enhancer.Config c=config();long at=Math.min(input.frames-1,seek.getProgress()*(long)input.rate),n=Math.min(20L*input.rate,input.frames-at);begin();clean(preview);clean(original);preview=original=null;File a=new File(getCacheDir(),"original.wav"),b=new File(getCacheDir(),"preview.wav");worker.execute(()->{try{AudioIO.render(input,a,at,n,bank,c,16,true,cancel,this::tick);AudioIO.render(input,b,at,n,bank,c,16,false,cancel,this::tick);runOnUiThread(()->{original=a;preview=b;done("Comparación lista. Escucha A y B.");});}catch(Exception e){a.delete();b.delete();done(e.getMessage());}});}
 void full(){if(input==null||bank==null)return;Enhancer.Config c=config();int bits=format.getSelectedItemPosition()==0?16:24;long required=input.frames*2*(bits/8)+4*1024*1024;if(getCacheDir().getUsableSpace()<required){status.setText("No hay suficiente espacio libre para exportar");return;}begin();clean(export);export=null;File f=new File(getCacheDir(),"enhanced.wav");worker.execute(()->{try{AudioIO.render(input,f,0,input.frames,bank,c,bits,false,cancel,this::tick);runOnUiThread(()->{export=f;done("Procesado. Selecciona dónde guardar.");Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.setType("audio/wav");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_TITLE,"ASMR-binaural.wav");startActivityForResult(i,2);});}catch(Exception e){f.delete();done(e.getMessage());}});}
 void play(File f){if(f==null)return;stopPlayer();try{player=new MediaPlayer();player.setDataSource(f.getAbsolutePath());player.prepare();player.start();}catch(Exception e){status.setText("No se pudo reproducir: "+e.getMessage());stopPlayer();}}
 void stopPlayer(){if(player!=null){try{player.release();}catch(Exception ignored){}player=null;}}
 @Override protected void onDestroy(){cancel.set(true);stopPlayer();worker.shutdownNow();super.onDestroy();}
}
