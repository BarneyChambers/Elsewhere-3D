import {gzipSync} from 'node:zlib'

// RFC 1952 header byte 9 identifies the compressor's operating system.
// Node writes 10 on Windows and 3 on Linux. These are binary web payloads
// with no OS-specific attributes. Use 255 (unknown) on every builder. The
// data, CRC and size are unchanged. zlib creates no optional header CRC.
export function pack(value,level=8){
  const bytes=gzipSync(value,{level})
  if(bytes[0]!==31||bytes[1]!==139||bytes[2]!==8||bytes[3]!==0)
    throw Error('Unexpected gzip header for offline content')
  bytes[9]=255
  return bytes.toString('base64')
}
