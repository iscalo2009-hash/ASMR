package com.zk.asmrenhancer;
import android.content.Context;
import android.net.Uri;
import android.media.*;
import java.io.*;
import java.nio.*;
import java.util.concurrent.atomic.AtomicBoolean;

final class AudioIO {
 interface Progress {void set(String s,int percent);}
 static final class Input {File raw;int rate,channels;long frames;double rms,sideRatio,peak;boolean stereo;final AutoProfile.Levels levels=new AutoProfile.Levels();final SpatialDirector.Analysis spatial=new SpatialDirector.Analysis();Input(File f){raw=f;}}
 static void check(AtomicBoolean cancel)throws IOException{if(cancel.get())throw new IOException("Cancelado");}
 static Input decode(Context context,Uri uri,File dest,AtomicBoolean cancel,Progress progress)throws Exception{
  MediaExtractor ex=new MediaExtractor();MediaCodec codec=null;Input data=new Input(dest);double sum=0,side=0,peak=0;long frames=0;
  try{ex.setDataSource(context,uri,null);int track=-1;MediaFormat fmt=null;for(int i=0;i<ex.getTrackCount();i++){MediaFormat f=ex.getTrackFormat(i);String mime=f.getString(MediaFormat.KEY_MIME);if(mime!=null&&mime.startsWith("audio/")){track=i;fmt=f;break;}}
   if(track<0)throw new IOException("No se encontró audio");ex.selectTrack(track);long duration=fmt.containsKey(MediaFormat.KEY_DURATION)?fmt.getLong(MediaFormat.KEY_DURATION):0;if(duration>0){long estimate=(long)(duration/1000000.0*fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)*(fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)*2L+6));if(dest.getUsableSpace()<estimate+32L*1024*1024&&dest.getParentFile().getUsableSpace()<estimate+32L*1024*1024)throw new IOException("Libera espacio para el audio temporal y el WAV final");}
   codec=MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));fmt.setInteger(MediaFormat.KEY_PCM_ENCODING,AudioFormat.ENCODING_PCM_16BIT);codec.configure(fmt,null,null,0);codec.start();
   data.rate=fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);data.channels=fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
   if(data.channels<1||data.channels>2||data.rate<16000||data.rate>96000)throw new IOException("Importa audio mono/estéreo de 16 a 96 kHz");
   boolean sent=false,done=false;MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();int stalled=0;
   try(BufferedOutputStream out=new BufferedOutputStream(new FileOutputStream(dest),65536)){
    while(!done){check(cancel);if(!sent){int idx=codec.dequeueInputBuffer(10000);if(idx>=0){ByteBuffer b=codec.getInputBuffer(idx);b.clear();int n=ex.readSampleData(b,0);if(n<0){codec.queueInputBuffer(idx,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);sent=true;}else{codec.queueInputBuffer(idx,0,n,ex.getSampleTime(),0);ex.advance();}}}
     int idx=codec.dequeueOutputBuffer(info,10000);if(idx==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){MediaFormat f=codec.getOutputFormat();int rate=f.getInteger(MediaFormat.KEY_SAMPLE_RATE),channels=f.getInteger(MediaFormat.KEY_CHANNEL_COUNT);if(frames>0&&(rate!=data.rate||channels!=data.channels))throw new IOException("Formato cambia durante grabación");data.rate=rate;data.channels=channels;int enc=f.containsKey(MediaFormat.KEY_PCM_ENCODING)?f.getInteger(MediaFormat.KEY_PCM_ENCODING):AudioFormat.ENCODING_PCM_16BIT;if(enc!=AudioFormat.ENCODING_PCM_16BIT||channels<1||channels>2||rate<16000||rate>96000)throw new IOException("Formato PCM no compatible");}
     else if(idx>=0){stalled=0;ByteBuffer b=codec.getOutputBuffer(idx);if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){b.position(info.offset);b.limit(info.offset+info.size);byte[] bytes=new byte[info.size];b.get(bytes);int stride=data.channels*2;if(bytes.length%stride!=0)throw new IOException("PCM desalineado");out.write(bytes);for(int i=0;i<bytes.length;i+=stride){double l=(short)((bytes[i]&255)|(bytes[i+1]<<8))/32768.,r=data.channels==2?(short)((bytes[i+2]&255)|(bytes[i+3]<<8))/32768.:l;double m=(l+r)*.5,s=(l-r)*.5;sum+=m*m;data.levels.add(m,data.rate);data.spatial.add(m,data.rate);side+=s*s;peak=Math.max(peak,Math.max(Math.abs(l),Math.abs(r)));frames++;}if(duration>0)progress.set("Analizando audio",Math.min(99,(int)(info.presentationTimeUs*100/duration)));if(frames*stride>2_000_000_000L)throw new IOException("Archivo demasiado largo para almacenamiento temporal");}
      done=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;codec.releaseOutputBuffer(idx,false);}
     else if(sent&&++stalled>2000)throw new IOException("El decodificador dejó de responder");
    }
   }
   if(frames==0)throw new IOException("Audio vacío");data.frames=frames;data.rms=10*Math.log10(sum/frames+1e-14);data.sideRatio=10*Math.log10((side+1e-14)/(sum+1e-14));data.peak=20*Math.log10(peak+1e-14);data.stereo=data.channels==2&&data.sideRatio>-30;data.levels.finish();data.spatial.finish();return data;
  }finally{if(codec!=null){try{codec.stop();}catch(Exception ignored){}codec.release();}ex.release();}
 }
 static void le(DataOutputStream d,long v,int n)throws IOException{for(int i=0;i<n;i++)d.writeByte((int)(v>>(8*i)));}
 static void header(DataOutputStream d,int rate,long frames,int bits)throws IOException{long bytes=frames*2*(bits/8);if(bytes>0xffffffffL-36)throw new IOException("WAV supera 4 GB");d.writeBytes("RIFF");le(d,36+bytes,4);d.writeBytes("WAVEfmt ");le(d,16,4);le(d,1,2);le(d,2,2);le(d,rate,4);le(d,rate*2*(bits/8),4);le(d,2*(bits/8),2);le(d,bits,2);d.writeBytes("data");le(d,bytes,4);}
 static void render(Input in,File dest,long start,long count,Enhancer.Bank bank,Enhancer.Config cfg,int bits,boolean original,AtomicBoolean cancel,Progress progress)throws Exception{
  if(start<0||count<=0||start+count>in.frames)throw new IOException("Intervalo inválido");Enhancer.Processor p=original?null:new Enhancer.Processor(bank,in.rate,cfg,in.stereo);
  try(RandomAccessFile raw=new RandomAccessFile(in.raw,"r");DataOutputStream out=new DataOutputStream(new BufferedOutputStream(new FileOutputStream(dest),65536))){
   header(out,in.rate,count,bits);raw.seek(start*in.channels*2L);double[] m=new double[Enhancer.H],s=new double[Enhancer.H];byte[] bytes=new byte[Enhancer.H*in.channels*2],encoded=new byte[Enhancer.H*2*(bits/8)];long read=0,written=0;int previous=0;
   while(read<count||(!original&&written<count)){check(cancel);java.util.Arrays.fill(m,0);java.util.Arrays.fill(s,0);int n=(int)Math.min(Enhancer.H,count-read);if(n>0)raw.readFully(bytes,0,n*in.channels*2);
    for(int i=0;i<n;i++){int j=i*in.channels*2;double l=(short)((bytes[j]&255)|(bytes[j+1]<<8))/32768.,r=in.channels==2?(short)((bytes[j+2]&255)|(bytes[j+3]<<8))/32768.:l;m[i]=(l+r)*.5;s[i]=(l-r)*.5;}
    if(original){int pos=0;for(int i=0;i<n;i++){pos=encode(encoded,pos,m[i]+s[i],bits);pos=encode(encoded,pos,m[i]-s[i],bits);}out.write(encoded,0,pos);written+=n;}
    else{double[][] a=p.process(m,s);int pos=0;for(int i=0;i<previous;i++){pos=encode(encoded,pos,a[0][i],bits);pos=encode(encoded,pos,a[1][i],bits);}out.write(encoded,0,pos);written+=previous;previous=n;}
    read+=n;if(written==count||written/in.rate!=(written-previous)/in.rate)progress.set(original?"Preparando original":"Restaurando y espacializando",Math.min(100,(int)(written*100/count)));
   }
  }
 }
 static int encode(byte[] out,int pos,double v,int bits){long scale=1L<<(bits-1),x=Math.max(-scale,Math.min(scale-1,Math.round(v*scale)));out[pos++]=(byte)x;out[pos++]=(byte)(x>>8);if(bits==24)out[pos++]=(byte)(x>>16);return pos;}
}
