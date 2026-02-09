#!/usr/bin/env node
/**
 * Skynet Binance Trading Bot
 * Paper trading + real trading support
 * Usage: node binance-bot.js [command]
 * Commands: balance, price <symbol>, ticker, test
 */

const https = require('https');
const crypto = require('crypto');

const API_KEY = 'pGEKN99izh4iGjTzSXkQwQzMtD0r6FC2LF1e8yXw0NbnvAjOm6zzSPWmsP2GTjkd';
const API_SECRET = 'b4V31o21pCZylCeqate4dMt8n5r8yElojWqyClmAoYl5m9zeKi83MypkMdBr6WcW';
const BASE = 'https://api.binance.com';
const FAPI = 'https://fapi.binance.com';

function sign(params) {
  const qs = new URLSearchParams(params).toString();
  const sig = crypto.createHmac('sha256', API_SECRET).update(qs).digest('hex');
  return qs + '&signature=' + sig;
}

function request(base, path, params = {}, method = 'GET', signed = false) {
  return new Promise((resolve, reject) => {
    let url;
    if (signed) {
      params.timestamp = Date.now();
      params.recvWindow = 5000;
      const qs = sign(params);
      url = `${base}${path}?${qs}`;
    } else {
      const qs = new URLSearchParams(params).toString();
      url = qs ? `${base}${path}?${qs}` : `${base}${path}`;
    }

    const opts = new URL(url);
    const reqOpts = {
      hostname: opts.hostname,
      path: opts.pathname + opts.search,
      method,
      headers: { 'X-MBX-APIKEY': API_KEY }
    };

    const req = https.request(reqOpts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error(data)); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function getBalance() {
  // Spot balance
  const spot = await request(BASE, '/api/v3/account', {}, 'GET', true);
  const balances = spot.balances?.filter(b => parseFloat(b.free) > 0 || parseFloat(b.locked) > 0) || [];
  
  console.log('💰 SPOT BAKİYE:');
  if (balances.length === 0) console.log('  (boş)');
  balances.forEach(b => {
    console.log(`  ${b.asset}: ${b.free} (kilitli: ${b.locked})`);
  });

  // Futures balance
  try {
    const fut = await request(FAPI, '/fapi/v2/balance', {}, 'GET', true);
    const fBal = fut.filter(b => parseFloat(b.balance) > 0);
    console.log('\n📊 FUTURES BAKİYE:');
    if (fBal.length === 0) console.log('  (boş)');
    fBal.forEach(b => {
      console.log(`  ${b.asset}: ${b.balance} (unrealized PNL: ${b.crossUnPnl})`);
    });
  } catch (e) {
    console.log('\n⚠️ Futures erişimi kapalı veya hata:', e.message?.substring(0, 100));
  }
}

async function getPrice(symbol = 'BTCUSDT') {
  const data = await request(BASE, '/api/v3/ticker/24hr', { symbol });
  console.log(`📈 ${symbol}:`);
  console.log(`  Fiyat: $${parseFloat(data.lastPrice).toLocaleString()}`);
  console.log(`  24h Değişim: ${data.priceChangePercent}%`);
  console.log(`  24h Hacim: $${(parseFloat(data.quoteVolume) / 1e6).toFixed(1)}M`);
  console.log(`  High: $${data.highPrice} | Low: $${data.lowPrice}`);
}

async function topTickers() {
  const pairs = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT'];
  console.log('📊 PİYASA ÖZETİ:\n');
  for (const symbol of pairs) {
    const d = await request(BASE, '/api/v3/ticker/24hr', { symbol });
    const change = parseFloat(d.priceChangePercent);
    const emoji = change >= 0 ? '🟢' : '🔴';
    console.log(`${emoji} ${symbol.replace('USDT','')}: $${parseFloat(d.lastPrice).toLocaleString()} (${change > 0 ? '+' : ''}${change.toFixed(2)}%)`);
  }
}

async function testConnection() {
  const time = await request(BASE, '/api/v3/time');
  console.log('✅ Binance bağlantısı başarılı!');
  console.log(`⏰ Server time: ${new Date(time.serverTime).toISOString()}`);
  
  // Test signed endpoint
  try {
    const acc = await request(BASE, '/api/v3/account', {}, 'GET', true);
    console.log(`✅ API Key çalışıyor! İzinler: canTrade=${acc.canTrade}, canWithdraw=${acc.canWithdraw}`);
    console.log(`📊 Maker fee: ${acc.makerCommission/100}% | Taker fee: ${acc.takerCommission/100}%`);
  } catch (e) {
    console.log('⚠️ Signed request hatası:', e.message?.substring(0, 200));
  }
}

// CLI
const cmd = process.argv[2] || 'test';
const arg = process.argv[3];

(async () => {
  try {
    switch (cmd) {
      case 'test': await testConnection(); break;
      case 'balance': case 'bal': await getBalance(); break;
      case 'price': await getPrice(arg || 'BTCUSDT'); break;
      case 'ticker': case 'market': await topTickers(); break;
      default: console.log('Komutlar: test, balance, price <SYMBOL>, ticker');
    }
  } catch (e) {
    console.error('❌ Hata:', e.message);
  }
})();
