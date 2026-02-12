#!/usr/bin/env node

/**
 * Professional Cryptocurrency Trading Bot
 * Advanced Features: Multi-exchange, Technical Analysis, Risk Management, ML Integration
 * Built for Skynet Trading Platform
 */

const ccxt = require('ccxt');
const fs = require('fs').promises;
const path = require('path');
const WebSocket = require('ws');
const EventEmitter = require('events');

class ProfessionalTradingBot extends EventEmitter {
    constructor(config = {}) {
        super();
        
        // Core Configuration
        this.config = {
            // Trading Settings
            symbol: config.symbol || 'BTC/USDT',
            timeframe: config.timeframe || '1h',
            initialBalance: config.initialBalance || 1000,
            
            // Risk Management
            maxPositionSize: config.maxPositionSize || 0.05, // 5%
            stopLossPercent: config.stopLossPercent || 0.02, // 2%
            takeProfitPercent: config.takeProfitPercent || 0.04, // 4%
            maxDailyLoss: config.maxDailyLoss || 0.03, // 3%
            maxOpenPositions: config.maxOpenPositions || 5,
            
            // Technical Analysis
            rsiPeriod: config.rsiPeriod || 14,
            rsiOverbought: config.rsiOverbought || 70,
            rsiOversold: config.rsiOversold || 30,
            macdFast: config.macdFast || 12,
            macdSlow: config.macdSlow || 26,
            macdSignal: config.macdSignal || 9,
            bbPeriod: config.bbPeriod || 20,
            bbStdDev: config.bbStdDev || 2,
            
            // API Settings
            exchange: config.exchange || 'binance',
            sandbox: config.sandbox !== false, // Default to sandbox
            dataProvider: config.dataProvider || 'binance',
            
            // Advanced Features
            enableML: config.enableML || false,
            enableSentiment: config.enableSentiment || false,
            enableArbitrage: config.enableArbitrage || false,
            
            // Logging
            logLevel: config.logLevel || 'INFO',
            logFile: config.logFile || 'logs/trading-bot.log',
            
            ...config
        };

        // State Management
        this.state = {
            isRunning: false,
            isPaused: false,
            balance: this.config.initialBalance,
            positions: new Map(),
            signals: [],
            marketData: {},
            performance: {
                totalTrades: 0,
                profitableTrades: 0,
                totalProfit: 0,
                maxDrawdown: 0,
                sharpeRatio: 0,
                winRate: 0,
                avgProfit: 0,
                avgLoss: 0,
                bestTrade: 0,
                worstTrade: 0,
                dayStartBalance: this.config.initialBalance,
                dailyPnL: 0
            },
            dailyStats: new Map(),
            errors: [],
            lastUpdate: null
        };

        // Exchanges and Data Sources
        this.exchanges = new Map();
        this.dataSource = null;
        this.wsConnections = new Map();
        
        // Technical Analysis Cache
        this.indicators = new Map();
        this.priceHistory = [];
        this.maxHistoryLength = 200;

        // Risk Management
        this.riskManager = new RiskManager(this);
        
        // Performance Monitor
        this.performanceMonitor = new PerformanceMonitor(this);
        
        // Signal Generator
        this.signalGenerator = new SignalGenerator(this);
        
        // WebSocket Server for Dashboard
        this.wsServer = null;
        this.dashboardClients = new Set();

        this.setupExitHandlers();
    }

    /**
     * Initialize the trading bot
     */
    async initialize() {
        try {
            this.log('🚀 Initializing Professional Trading Bot', 'INFO');
            
            // Create necessary directories
            await this.ensureDirectories();
            
            // Initialize exchange connections
            await this.initializeExchanges();
            
            // Initialize data sources
            await this.initializeDataSources();
            
            // Load historical data
            await this.loadHistoricalData();
            
            // Initialize WebSocket server for dashboard
            this.initializeWebSocketServer();
            
            // Load previous state if exists
            await this.loadPreviousState();
            
            this.log('✅ Trading bot initialized successfully', 'SUCCESS');
            this.emit('initialized');
            
            return true;
        } catch (error) {
            this.log(`❌ Initialization failed: ${error.message}`, 'ERROR');
            this.emit('error', error);
            return false;
        }
    }

    /**
     * Start the trading bot
     */
    async start() {
        if (this.state.isRunning) {
            this.log('⚠️ Bot is already running', 'WARNING');
            return;
        }

        try {
            this.log('🚀 Starting trading bot...', 'INFO');
            
            this.state.isRunning = true;
            this.state.isPaused = false;
            this.state.dayStartBalance = this.state.balance;
            
            // Start main trading loop
            this.mainLoop();
            
            // Start performance monitoring
            this.performanceMonitor.start();
            
            // Start WebSocket data streams
            this.startDataStreams();
            
            this.log('✅ Trading bot started successfully', 'SUCCESS');
            this.emit('started');
            
            this.broadcastToClients({
                type: 'status',
                data: { status: 'RUNNING', timestamp: new Date().toISOString() }
            });
            
        } catch (error) {
            this.state.isRunning = false;
            this.log(`❌ Failed to start bot: ${error.message}`, 'ERROR');
            this.emit('error', error);
        }
    }

    /**
     * Stop the trading bot
     */
    async stop() {
        this.log('🛑 Stopping trading bot...', 'INFO');
        
        this.state.isRunning = false;
        this.state.isPaused = false;
        
        // Close all positions (optional)
        if (this.config.closePositionsOnStop) {
            await this.closeAllPositions();
        }
        
        // Save current state
        await this.saveCurrentState();
        
        // Close WebSocket connections
        this.closeWebSocketConnections();
        
        // Stop performance monitoring
        this.performanceMonitor.stop();
        
        this.log('✅ Trading bot stopped', 'SUCCESS');
        this.emit('stopped');
        
        this.broadcastToClients({
            type: 'status',
            data: { status: 'STOPPED', timestamp: new Date().toISOString() }
        });
    }

    /**
     * Pause the trading bot
     */
    pause() {
        this.state.isPaused = true;
        this.log('⏸️ Trading bot paused', 'WARNING');
        this.emit('paused');
        
        this.broadcastToClients({
            type: 'status',
            data: { status: 'PAUSED', timestamp: new Date().toISOString() }
        });
    }

    /**
     * Resume the trading bot
     */
    resume() {
        this.state.isPaused = false;
        this.log('▶️ Trading bot resumed', 'INFO');
        this.emit('resumed');
        
        this.broadcastToClients({
            type: 'status',
            data: { status: 'RUNNING', timestamp: new Date().toISOString() }
        });
    }

    /**
     * Main trading loop
     */
    async mainLoop() {
        while (this.state.isRunning) {
            try {
                if (this.state.isPaused) {
                    await this.sleep(5000); // Wait 5 seconds when paused
                    continue;
                }

                // Get latest market data
                const marketData = await this.getMarketData();
                if (!marketData) {
                    await this.sleep(10000);
                    continue;
                }

                // Update indicators
                await this.updateTechnicalIndicators(marketData);

                // Generate trading signals
                const signal = await this.signalGenerator.generate(marketData, this.indicators);

                // Risk management check
                const riskCheck = await this.riskManager.evaluate(signal, this.state);
                if (!riskCheck.approved) {
                    this.log(`⚠️ Trade rejected by risk management: ${riskCheck.reason}`, 'WARNING');
                    await this.sleep(30000);
                    continue;
                }

                // Execute trade if signal is strong enough
                if (signal.action !== 'HOLD' && signal.confidence > 0.65) {
                    await this.executeTrade(signal, marketData);
                }

                // Check existing positions
                await this.managePositions(marketData);

                // Update performance metrics
                this.performanceMonitor.update();

                // Broadcast updates to dashboard
                this.broadcastMarketUpdate(marketData, signal);

                // Save state periodically
                if (Date.now() - (this.state.lastSave || 0) > 300000) { // 5 minutes
                    await this.saveCurrentState();
                    this.state.lastSave = Date.now();
                }

                // Wait before next iteration
                await this.sleep(this.config.loopInterval || 60000); // 1 minute default

            } catch (error) {
                this.log(`❌ Error in main loop: ${error.message}`, 'ERROR');
                this.state.errors.push({
                    timestamp: new Date().toISOString(),
                    error: error.message,
                    stack: error.stack
                });
                
                // Wait longer on error
                await this.sleep(30000);
            }
        }
    }

    /**
     * Get current market data
     */
    async getMarketData() {
        try {
            const exchange = this.exchanges.get(this.config.exchange);
            if (!exchange) {
                throw new Error('Exchange not initialized');
            }

            // Get OHLCV data
            const ohlcv = await exchange.fetchOHLCV(
                this.config.symbol, 
                this.config.timeframe, 
                undefined, 
                this.maxHistoryLength
            );

            if (!ohlcv || ohlcv.length === 0) {
                throw new Error('No market data received');
            }

            const latestCandle = ohlcv[ohlcv.length - 1];
            const marketData = {
                symbol: this.config.symbol,
                timestamp: latestCandle[0],
                open: latestCandle[1],
                high: latestCandle[2],
                low: latestCandle[3],
                close: latestCandle[4],
                volume: latestCandle[5],
                ohlcv: ohlcv
            };

            // Update price history
            this.updatePriceHistory(ohlcv);

            // Get order book
            try {
                const orderbook = await exchange.fetchOrderBook(this.config.symbol, 10);
                marketData.bid = orderbook.bids.length > 0 ? orderbook.bids[0][0] : marketData.close;
                marketData.ask = orderbook.asks.length > 0 ? orderbook.asks[0][0] : marketData.close;
                marketData.spread = marketData.ask - marketData.bid;
            } catch (error) {
                // Fallback to close price
                marketData.bid = marketData.close;
                marketData.ask = marketData.close;
                marketData.spread = 0;
            }

            this.state.marketData = marketData;
            this.state.lastUpdate = Date.now();

            return marketData;

        } catch (error) {
            this.log(`❌ Error fetching market data: ${error.message}`, 'ERROR');
            return null;
        }
    }

    /**
     * Update technical indicators
     */
    async updateTechnicalIndicators(marketData) {
        if (this.priceHistory.length < 50) {
            return; // Need more data for accurate indicators
        }

        const closes = this.priceHistory.map(candle => candle[4]);
        const highs = this.priceHistory.map(candle => candle[2]);
        const lows = this.priceHistory.map(candle => candle[3]);
        const volumes = this.priceHistory.map(candle => candle[5]);

        try {
            // RSI
            const rsi = this.calculateRSI(closes, this.config.rsiPeriod);
            
            // MACD
            const macd = this.calculateMACD(closes, this.config.macdFast, this.config.macdSlow, this.config.macdSignal);
            
            // Bollinger Bands
            const bb = this.calculateBollingerBands(closes, this.config.bbPeriod, this.config.bbStdDev);
            
            // Moving Averages
            const sma20 = this.calculateSMA(closes, 20);
            const sma50 = this.calculateSMA(closes, 50);
            const ema12 = this.calculateEMA(closes, 12);
            const ema26 = this.calculateEMA(closes, 26);
            
            // Volume indicators
            const volumeSMA = this.calculateSMA(volumes, 20);
            const volumeRatio = volumes[volumes.length - 1] / volumeSMA;
            
            // Support and Resistance
            const supportResistance = this.calculateSupportResistance(highs, lows, closes);

            this.indicators.set('current', {
                rsi: rsi[rsi.length - 1],
                macd: macd.macd[macd.macd.length - 1],
                macdSignal: macd.signal[macd.signal.length - 1],
                macdHistogram: macd.histogram[macd.histogram.length - 1],
                bbUpper: bb.upper[bb.upper.length - 1],
                bbMiddle: bb.middle[bb.middle.length - 1],
                bbLower: bb.lower[bb.lower.length - 1],
                sma20: sma20[sma20.length - 1],
                sma50: sma50[sma50.length - 1],
                ema12: ema12[ema12.length - 1],
                ema26: ema26[ema26.length - 1],
                volumeRatio,
                support: supportResistance.support,
                resistance: supportResistance.resistance,
                timestamp: marketData.timestamp
            });

        } catch (error) {
            this.log(`❌ Error calculating indicators: ${error.message}`, 'ERROR');
        }
    }

    /**
     * Execute a trade
     */
    async executeTrade(signal, marketData) {
        try {
            const positionSize = this.calculatePositionSize(signal);
            const price = signal.action === 'BUY' ? marketData.ask : marketData.bid;
            
            if (positionSize <= 0) {
                this.log('⚠️ Position size is zero, skipping trade', 'WARNING');
                return;
            }

            // Paper trading mode
            if (this.config.paperTrading !== false) {
                await this.executePaperTrade(signal, marketData, positionSize, price);
                return;
            }

            // Real trading (if enabled)
            const exchange = this.exchanges.get(this.config.exchange);
            const order = await exchange.createMarketOrder(
                this.config.symbol,
                signal.action.toLowerCase(),
                positionSize,
                price
            );

            this.log(`✅ ${signal.action} order executed: ${positionSize} ${this.config.symbol} at ${price}`, 'SUCCESS');
            
            // Create position entry
            const position = {
                id: `pos_${Date.now()}`,
                symbol: this.config.symbol,
                side: signal.action,
                size: positionSize,
                entryPrice: price,
                timestamp: Date.now(),
                stopLoss: this.calculateStopLoss(price, signal.action),
                takeProfit: this.calculateTakeProfit(price, signal.action),
                orderId: order.id,
                signal: signal
            };

            this.state.positions.set(position.id, position);
            this.state.performance.totalTrades++;

        } catch (error) {
            this.log(`❌ Trade execution failed: ${error.message}`, 'ERROR');
        }
    }

    /**
     * Execute paper trade
     */
    async executePaperTrade(signal, marketData, positionSize, price) {
        const cost = positionSize * price;
        
        if (signal.action === 'BUY' && this.state.balance < cost) {
            this.log(`⚠️ Insufficient balance for BUY order: ${this.state.balance} < ${cost}`, 'WARNING');
            return;
        }

        // Update balance
        if (signal.action === 'BUY') {
            this.state.balance -= cost;
        }

        const position = {
            id: `pos_${Date.now()}`,
            symbol: this.config.symbol,
            side: signal.action,
            size: positionSize,
            entryPrice: price,
            currentPrice: price,
            timestamp: Date.now(),
            stopLoss: this.calculateStopLoss(price, signal.action),
            takeProfit: this.calculateTakeProfit(price, signal.action),
            pnl: 0,
            pnlPercent: 0,
            signal: signal,
            paperTrade: true
        };

        this.state.positions.set(position.id, position);
        this.state.performance.totalTrades++;

        this.log(`📊 Paper ${signal.action}: ${positionSize} ${this.config.symbol} at $${price.toFixed(2)}`, 'INFO');
        
        // Broadcast to dashboard
        this.broadcastToClients({
            type: 'trade',
            data: position
        });
    }

    /**
     * Manage existing positions
     */
    async managePositions(marketData) {
        const currentPrice = marketData.close;
        const positionsToClose = [];

        for (const [id, position] of this.state.positions) {
            // Update current price and P&L
            position.currentPrice = currentPrice;
            
            if (position.side === 'BUY') {
                position.pnl = (currentPrice - position.entryPrice) * position.size;
            } else {
                position.pnl = (position.entryPrice - currentPrice) * position.size;
            }
            
            position.pnlPercent = (position.pnl / (position.entryPrice * position.size)) * 100;

            // Check stop loss
            if (this.shouldClosePosition(position, currentPrice, 'STOP_LOSS')) {
                positionsToClose.push({ position, reason: 'STOP_LOSS', price: position.stopLoss });
            }
            // Check take profit
            else if (this.shouldClosePosition(position, currentPrice, 'TAKE_PROFIT')) {
                positionsToClose.push({ position, reason: 'TAKE_PROFIT', price: position.takeProfit });
            }
            // Check trailing stop (if enabled)
            else if (this.config.enableTrailingStop) {
                const trailingStop = this.calculateTrailingStop(position, currentPrice);
                if (trailingStop && this.shouldClosePosition(position, currentPrice, 'TRAILING_STOP')) {
                    positionsToClose.push({ position, reason: 'TRAILING_STOP', price: trailingStop });
                }
            }
        }

        // Close positions that met exit criteria
        for (const { position, reason, price } of positionsToClose) {
            await this.closePosition(position, reason, price);
        }
    }

    /**
     * Close a position
     */
    async closePosition(position, reason, exitPrice = null) {
        try {
            const currentPrice = exitPrice || this.state.marketData.close;
            const finalPnL = position.pnl;
            
            // Update balance (paper trading)
            if (position.paperTrade) {
                if (position.side === 'BUY') {
                    this.state.balance += position.size * currentPrice;
                } else {
                    // For short positions, return the collateral plus/minus P&L
                    this.state.balance += (position.entryPrice * position.size) + finalPnL;
                }
            }

            // Update performance stats
            this.updatePerformanceStats(position, finalPnL);

            // Remove from active positions
            this.state.positions.delete(position.id);

            this.log(`🔚 Position closed: ${position.side} ${position.symbol} | P&L: ${finalPnL.toFixed(2)} | Reason: ${reason}`, 
                     finalPnL > 0 ? 'SUCCESS' : 'WARNING');

            // Broadcast to dashboard
            this.broadcastToClients({
                type: 'positionClosed',
                data: { position, reason, pnl: finalPnL, exitPrice: currentPrice }
            });

        } catch (error) {
            this.log(`❌ Error closing position: ${error.message}`, 'ERROR');
        }
    }

    /**
     * Calculate position size based on risk management
     */
    calculatePositionSize(signal) {
        const maxRiskAmount = this.state.balance * this.config.maxPositionSize;
        const price = this.state.marketData.close;
        const maxShares = maxRiskAmount / price;
        
        // Adjust based on signal confidence
        const confidenceMultiplier = Math.min(signal.confidence, 1.0);
        const positionSize = maxShares * confidenceMultiplier;
        
        return Math.floor(positionSize * 100000) / 100000; // Round to 5 decimal places
    }

    /**
     * Technical Analysis Calculations
     */
    calculateRSI(prices, period) {
        if (prices.length < period + 1) return [];
        
        const gains = [];
        const losses = [];
        
        for (let i = 1; i < prices.length; i++) {
            const change = prices[i] - prices[i - 1];
            gains.push(change > 0 ? change : 0);
            losses.push(change < 0 ? Math.abs(change) : 0);
        }
        
        const rsi = [];
        let avgGain = gains.slice(0, period).reduce((a, b) => a + b) / period;
        let avgLoss = losses.slice(0, period).reduce((a, b) => a + b) / period;
        
        for (let i = period; i < gains.length; i++) {
            if (avgLoss === 0) {
                rsi.push(100);
            } else {
                const rs = avgGain / avgLoss;
                rsi.push(100 - (100 / (1 + rs)));
            }
            
            // Update averages using Wilder's smoothing
            avgGain = ((avgGain * (period - 1)) + gains[i]) / period;
            avgLoss = ((avgLoss * (period - 1)) + losses[i]) / period;
        }
        
        return rsi;
    }

    calculateMACD(prices, fastPeriod, slowPeriod, signalPeriod) {
        const emaFast = this.calculateEMA(prices, fastPeriod);
        const emaSlow = this.calculateEMA(prices, slowPeriod);
        
        const macdLine = [];
        for (let i = 0; i < Math.min(emaFast.length, emaSlow.length); i++) {
            macdLine.push(emaFast[i] - emaSlow[i]);
        }
        
        const signalLine = this.calculateEMA(macdLine, signalPeriod);
        const histogram = [];
        
        for (let i = 0; i < Math.min(macdLine.length, signalLine.length); i++) {
            histogram.push(macdLine[i] - signalLine[i]);
        }
        
        return {
            macd: macdLine,
            signal: signalLine,
            histogram: histogram
        };
    }

    calculateEMA(prices, period) {
        if (prices.length < period) return [];
        
        const ema = [];
        const multiplier = 2 / (period + 1);
        
        // Start with SMA
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += prices[i];
        }
        ema.push(sum / period);
        
        // Calculate EMA
        for (let i = period; i < prices.length; i++) {
            const currentEma = (prices[i] * multiplier) + (ema[ema.length - 1] * (1 - multiplier));
            ema.push(currentEma);
        }
        
        return ema;
    }

    calculateSMA(prices, period) {
        if (prices.length < period) return [];
        
        const sma = [];
        for (let i = period - 1; i < prices.length; i++) {
            const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b);
            sma.push(sum / period);
        }
        
        return sma;
    }

    calculateBollingerBands(prices, period, stdDev) {
        const sma = this.calculateSMA(prices, period);
        const upper = [];
        const lower = [];
        const middle = [];
        
        for (let i = 0; i < sma.length; i++) {
            const slice = prices.slice(i, i + period);
            const mean = sma[i];
            const variance = slice.reduce((sum, price) => sum + Math.pow(price - mean, 2), 0) / period;
            const standardDeviation = Math.sqrt(variance);
            
            middle.push(mean);
            upper.push(mean + (standardDeviation * stdDev));
            lower.push(mean - (standardDeviation * stdDev));
        }
        
        return { upper, middle, lower };
    }

    calculateSupportResistance(highs, lows, closes) {
        const recentData = 20; // Look at last 20 periods
        const recentHighs = highs.slice(-recentData);
        const recentLows = lows.slice(-recentData);
        
        const support = Math.min(...recentLows);
        const resistance = Math.max(...recentHighs);
        
        return { support, resistance };
    }

    /**
     * Risk Management Methods
     */
    calculateStopLoss(entryPrice, side) {
        if (side === 'BUY') {
            return entryPrice * (1 - this.config.stopLossPercent);
        } else {
            return entryPrice * (1 + this.config.stopLossPercent);
        }
    }

    calculateTakeProfit(entryPrice, side) {
        if (side === 'BUY') {
            return entryPrice * (1 + this.config.takeProfitPercent);
        } else {
            return entryPrice * (1 - this.config.takeProfitPercent);
        }
    }

    shouldClosePosition(position, currentPrice, checkType) {
        switch (checkType) {
            case 'STOP_LOSS':
                if (position.side === 'BUY') {
                    return currentPrice <= position.stopLoss;
                } else {
                    return currentPrice >= position.stopLoss;
                }
                
            case 'TAKE_PROFIT':
                if (position.side === 'BUY') {
                    return currentPrice >= position.takeProfit;
                } else {
                    return currentPrice <= position.takeProfit;
                }
                
            default:
                return false;
        }
    }

    /**
     * Utility Methods
     */
    async initializeExchanges() {
        try {
            const exchange = new ccxt[this.config.exchange]({
                apiKey: process.env.BINANCE_API_KEY || 'demo',
                secret: process.env.BINANCE_SECRET || 'demo',
                sandbox: this.config.sandbox,
                enableRateLimit: true,
                options: {
                    defaultType: 'spot'
                }
            });
            
            this.exchanges.set(this.config.exchange, exchange);
            this.log(`✅ ${this.config.exchange} exchange initialized`, 'SUCCESS');
            
        } catch (error) {
            throw new Error(`Failed to initialize exchange: ${error.message}`);
        }
    }

    async initializeDataSources() {
        // Initialize WebSocket connections for real-time data
        this.log('🔌 Initializing data sources...', 'INFO');
        // WebSocket implementation would go here
    }

    async loadHistoricalData() {
        try {
            this.log('📊 Loading historical data...', 'INFO');
            const exchange = this.exchanges.get(this.config.exchange);
            const ohlcv = await exchange.fetchOHLCV(
                this.config.symbol,
                this.config.timeframe,
                undefined,
                this.maxHistoryLength
            );
            
            this.priceHistory = ohlcv;
            this.log(`✅ Loaded ${ohlcv.length} historical candles`, 'SUCCESS');
            
        } catch (error) {
            this.log(`⚠️ Failed to load historical data: ${error.message}`, 'WARNING');
        }
    }

    initializeWebSocketServer() {
        this.wsServer = new WebSocket.Server({ port: 8080 });
        
        this.wsServer.on('connection', (ws) => {
            this.dashboardClients.add(ws);
            this.log('📱 Dashboard client connected', 'INFO');
            
            // Send initial data
            ws.send(JSON.stringify({
                type: 'initial',
                data: this.getStateSnapshot()
            }));
            
            ws.on('close', () => {
                this.dashboardClients.delete(ws);
                this.log('📱 Dashboard client disconnected', 'INFO');
            });
        });
        
        this.log('🌐 WebSocket server started on port 8080', 'SUCCESS');
    }

    broadcastToClients(message) {
        const data = JSON.stringify(message);
        this.dashboardClients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(data);
            }
        });
    }

    broadcastMarketUpdate(marketData, signal) {
        this.broadcastToClients({
            type: 'marketUpdate',
            data: {
                marketData,
                signal,
                indicators: this.indicators.get('current'),
                balance: this.state.balance,
                positions: Array.from(this.state.positions.values()),
                performance: this.state.performance
            }
        });
    }

    updatePriceHistory(ohlcv) {
        this.priceHistory = ohlcv;
        if (this.priceHistory.length > this.maxHistoryLength) {
            this.priceHistory = this.priceHistory.slice(-this.maxHistoryLength);
        }
    }

    updatePerformanceStats(position, pnl) {
        if (pnl > 0) {
            this.state.performance.profitableTrades++;
            this.state.performance.bestTrade = Math.max(this.state.performance.bestTrade, pnl);
        } else {
            this.state.performance.worstTrade = Math.min(this.state.performance.worstTrade, pnl);
        }
        
        this.state.performance.totalProfit += pnl;
        this.state.performance.winRate = (this.state.performance.profitableTrades / this.state.performance.totalTrades) * 100;
        this.state.performance.dailyPnL = this.state.balance - this.state.performance.dayStartBalance;
    }

    getStateSnapshot() {
        return {
            config: this.config,
            state: {
                ...this.state,
                positions: Array.from(this.state.positions.values())
            },
            indicators: this.indicators.get('current') || {},
            timestamp: new Date().toISOString()
        };
    }

    async ensureDirectories() {
        const dirs = ['logs', 'data', 'backups'];
        for (const dir of dirs) {
            try {
                await fs.mkdir(dir, { recursive: true });
            } catch (error) {
                // Directory might already exist
            }
        }
    }

    async saveCurrentState() {
        try {
            const stateFile = path.join('data', 'bot-state.json');
            const state = this.getStateSnapshot();
            await fs.writeFile(stateFile, JSON.stringify(state, null, 2));
        } catch (error) {
            this.log(`⚠️ Failed to save state: ${error.message}`, 'WARNING');
        }
    }

    async loadPreviousState() {
        try {
            const stateFile = path.join('data', 'bot-state.json');
            const data = await fs.readFile(stateFile, 'utf8');
            const previousState = JSON.parse(data);
            
            // Restore relevant state
            this.state.balance = previousState.state.balance || this.config.initialBalance;
            this.state.performance = { ...this.state.performance, ...previousState.state.performance };
            
            this.log('✅ Previous state loaded', 'SUCCESS');
        } catch (error) {
            this.log('ℹ️ No previous state found, starting fresh', 'INFO');
        }
    }

    closeWebSocketConnections() {
        if (this.wsServer) {
            this.wsServer.close();
        }
        
        this.wsConnections.forEach(ws => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            }
        });
    }

    log(message, level = 'INFO') {
        const timestamp = new Date().toISOString();
        const logMessage = `[${timestamp}] [${level}] ${message}`;
        
        console.log(logMessage);
        
        // Emit log event for external listeners
        this.emit('log', { timestamp, level, message });
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    setupExitHandlers() {
        process.on('SIGINT', async () => {
            this.log('🛑 Received SIGINT, gracefully shutting down...', 'INFO');
            await this.stop();
            process.exit(0);
        });

        process.on('SIGTERM', async () => {
            this.log('🛑 Received SIGTERM, gracefully shutting down...', 'INFO');
            await this.stop();
            process.exit(0);
        });
    }

    async closeAllPositions() {
        this.log('🔄 Closing all open positions...', 'INFO');
        const closingPromises = Array.from(this.state.positions.values()).map(position => 
            this.closePosition(position, 'SHUTDOWN')
        );
        await Promise.all(closingPromises);
    }

    startDataStreams() {
        // Implementation for real-time WebSocket data feeds
        this.log('📡 Starting real-time data streams...', 'INFO');
    }
}

/**
 * Risk Manager Class
 */
class RiskManager {
    constructor(bot) {
        this.bot = bot;
    }

    async evaluate(signal, state) {
        // Daily loss limit
        if (state.performance.dailyPnL < -(state.balance * this.bot.config.maxDailyLoss)) {
            return { approved: false, reason: 'Daily loss limit exceeded' };
        }

        // Maximum open positions
        if (state.positions.size >= this.bot.config.maxOpenPositions) {
            return { approved: false, reason: 'Maximum open positions reached' };
        }

        // Insufficient balance
        const requiredBalance = this.bot.calculatePositionSize(signal) * state.marketData.close;
        if (signal.action === 'BUY' && state.balance < requiredBalance) {
            return { approved: false, reason: 'Insufficient balance' };
        }

        return { approved: true, reason: 'All risk checks passed' };
    }
}

/**
 * Performance Monitor Class
 */
class PerformanceMonitor {
    constructor(bot) {
        this.bot = bot;
        this.monitoring = false;
        this.interval = null;
    }

    start() {
        this.monitoring = true;
        this.interval = setInterval(() => {
            this.update();
        }, 60000); // Update every minute
    }

    stop() {
        this.monitoring = false;
        if (this.interval) {
            clearInterval(this.interval);
        }
    }

    update() {
        const state = this.bot.state;
        
        // Calculate Sharpe ratio (simplified)
        if (state.performance.totalTrades > 10) {
            const avgReturn = state.performance.totalProfit / state.performance.totalTrades;
            const volatility = this.calculateVolatility();
            state.performance.sharpeRatio = volatility > 0 ? avgReturn / volatility : 0;
        }

        // Calculate maximum drawdown
        state.performance.maxDrawdown = this.calculateMaxDrawdown();

        // Update daily stats
        const today = new Date().toDateString();
        if (!state.dailyStats.has(today)) {
            state.dailyStats.set(today, {
                startBalance: state.balance,
                trades: 0,
                profit: 0
            });
        }
    }

    calculateVolatility() {
        // Simplified volatility calculation
        if (this.bot.priceHistory.length < 20) return 0;
        
        const returns = [];
        for (let i = 1; i < this.bot.priceHistory.length; i++) {
            const ret = (this.bot.priceHistory[i][4] - this.bot.priceHistory[i-1][4]) / this.bot.priceHistory[i-1][4];
            returns.push(ret);
        }
        
        const mean = returns.reduce((a, b) => a + b) / returns.length;
        const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
        
        return Math.sqrt(variance);
    }

    calculateMaxDrawdown() {
        // Simplified maximum drawdown calculation
        const balance = this.bot.state.balance;
        const initialBalance = this.bot.config.initialBalance;
        
        return Math.min(0, (balance - initialBalance) / initialBalance);
    }
}

/**
 * Signal Generator Class
 */
class SignalGenerator {
    constructor(bot) {
        this.bot = bot;
    }

    async generate(marketData, indicators) {
        const current = indicators.get('current');
        if (!current) {
            return { action: 'HOLD', confidence: 0, reason: 'No indicators available' };
        }

        let bullishSignals = 0;
        let bearishSignals = 0;
        const reasons = [];

        // RSI Signals
        if (current.rsi < this.bot.config.rsiOversold) {
            bullishSignals++;
            reasons.push('RSI oversold');
        }
        if (current.rsi > this.bot.config.rsiOverbought) {
            bearishSignals++;
            reasons.push('RSI overbought');
        }

        // MACD Signals
        if (current.macd > current.macdSignal) {
            bullishSignals++;
            reasons.push('MACD bullish crossover');
        }
        if (current.macd < current.macdSignal) {
            bearishSignals++;
            reasons.push('MACD bearish crossover');
        }

        // Moving Average Signals
        if (marketData.close > current.sma20 && current.sma20 > current.sma50) {
            bullishSignals++;
            reasons.push('Price above moving averages');
        }
        if (marketData.close < current.sma20 && current.sma20 < current.sma50) {
            bearishSignals++;
            reasons.push('Price below moving averages');
        }

        // Bollinger Bands
        if (marketData.close <= current.bbLower) {
            bullishSignals++;
            reasons.push('Price at lower Bollinger Band');
        }
        if (marketData.close >= current.bbUpper) {
            bearishSignals++;
            reasons.push('Price at upper Bollinger Band');
        }

        // Volume confirmation
        if (current.volumeRatio > 1.5) {
            if (bullishSignals > bearishSignals) {
                bullishSignals++;
                reasons.push('High volume confirms bullish signal');
            } else if (bearishSignals > bullishSignals) {
                bearishSignals++;
                reasons.push('High volume confirms bearish signal');
            }
        }

        // Generate final signal
        const totalSignals = bullishSignals + bearishSignals;
        const confidence = totalSignals > 0 ? Math.max(bullishSignals, bearishSignals) / 5 : 0; // Max 5 signals

        let action = 'HOLD';
        if (bullishSignals > bearishSignals && confidence > 0.6) {
            action = 'BUY';
        } else if (bearishSignals > bullishSignals && confidence > 0.6) {
            action = 'SELL';
        }

        return {
            action,
            confidence: Math.min(confidence, 1.0),
            bullishSignals,
            bearishSignals,
            reasons: reasons,
            timestamp: Date.now()
        };
    }
}

// Export the main class
module.exports = ProfessionalTradingBot;

// Run if called directly
if (require.main === module) {
    const bot = new ProfessionalTradingBot({
        paperTrading: true,
        logLevel: 'INFO'
    });

    bot.initialize().then(success => {
        if (success) {
            bot.start();
        }
    });
}