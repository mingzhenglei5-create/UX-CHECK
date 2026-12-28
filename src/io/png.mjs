import {PNG} from 'pngjs';
import {crc32} from 'node:zlib';
import {check,hash} from './task.mjs';
export function decode(bytes){
  check(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a','PNG');
  let end=false,data=false,profile=[],chunks=0;
  for(let i=8;i<bytes.length;){
    const n=bytes.readUInt32BE(i),name=bytes.toString('latin1',i+4,i+8),j=i+8+n;
    check(++chunks<10000 && j+4<=bytes.length && crc32(bytes.subarray(i+4,j))===bytes.readUInt32BE(j)
      && !['acTL','fcTL','fdAT'].includes(name),'PNG');
    if(name==='IHDR'||i===8){
      const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
      check(name==='IHDR'&&i===8&&n===13&&w&&h&&w*h<=4e7&&Math.max(w,h)<=100000
        &&bytes[24]===8&&[0,2,3,4,6].includes(bytes[25])&&!bytes[26]&&!bytes[27]&&!bytes[28],'PNG');
    }
    if(['iCCP','gAMA','cHRM','sRGB','cICP'].includes(name))profile.push(hash(bytes.subarray(i+4,j)));
    if(name==='IDAT')data=true;
    if(name==='IEND'){check(!n&&j+4===bytes.length,'PNG');end=true}
    i=j+4;
  }
  check(end&&data,'PNG');
  const img=PNG.sync.read(bytes,{checkCRC:true});
  check(img.data.length===img.width*img.height*4,'PNG');
  img.alpha=false;
  for(let i=3;i<img.data.length;i+=4)if(img.data[i]!==255){img.alpha=true;break}
  img.profile=profile.length?profile.sort().join(':'):'assumed-sRGB';
  return img;
}
