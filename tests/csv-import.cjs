'use strict';
const assert = require('node:assert/strict');
const {parseDelimited, extractEmails} = require('../csv-import.js');

assert.deepEqual(parseDelimited('email,password,recovery_email\na@example.com,"secret, with comma",r@example.com'),
  [['email','password','recovery_email'],['a@example.com','secret, with comma','r@example.com']]);
assert.deepEqual(extractEmails(parseDelimited('email,password,recovery_email\na@example.com,"secret, with comma",r@example.com')),
  ['a@example.com']);
assert.deepEqual(parseDelimited('email\tremarks\r\nb@example.com\t"one\ttwo"'),
  [['email','remarks'],['b@example.com','one\ttwo']]);
assert.deepEqual(parseDelimited('email,remarks\nc@example.com,"line one\nline two"'),
  [['email','remarks'],['c@example.com','line one\nline two']]);
assert.deepEqual(parseDelimited('email,remarks\nd@example.com,"a ""quote"""'),
  [['email','remarks'],['d@example.com','a "quote"']]);
assert.deepEqual(extractEmails(parseDelimited('e@example.com\nf@example.com')),['e@example.com','f@example.com']);
assert.throws(()=>extractEmails(parseDelimited('g@example.com,private-password')),/email header/);
assert.throws(()=>parseDelimited('email,remarks\na@example.com,"unfinished'),/unclosed/);
console.log('CSV import regression tests passed');
