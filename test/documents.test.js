import test from 'node:test';
import assert from 'node:assert/strict';
import {Document,Paragraph,Packer} from 'docx';
import {isSupported,verifyZipLimits} from '../documents.js';
test('supported file types are explicit',()=>{assert.equal(isSupported('file.PDF'),true);assert.equal(isSupported('file.docx'),true);assert.equal(isSupported('file.exe'),false)});
test('valid Word ZIP passes limits and invalid ZIP fails',async()=>{const b=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Test')]}]}));const ab=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);assert.doesNotThrow(()=>verifyZipLimits(ab));assert.throws(()=>verifyZipLimits(ab,10));assert.throws(()=>verifyZipLimits(new ArrayBuffer(10)))});
