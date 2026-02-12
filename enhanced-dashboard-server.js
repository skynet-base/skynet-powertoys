#!/usr/bin/env node

/**
 * Enhanced Trading Dashboard Server
 * Professional-grade server with WebSocket, REST API, and real-time updates
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs').promises;
const cors = require('cors');

class EnhancedDashboardServer {
    constructor(port = 3000, wsPort = 8080) {
        this.port = port;
        this.wsPort = wsPort;
        
        // Express app setup
        this.app = express();
        this.server = http.createServer(this.app);
        
        // WebSocket server
        this.wss = new WebSocket.Server({ port: wsPort });
        this.clients = new Set();
        
        // Data storage
        this.tradingData = {
            status: 'STOPPED',
            balance: 1000.00,
            initialBalance: 1000.00,
            positions: new Map(),
            trades: [],
            signals: [],
            marketData: {
                symbol: 'BTC/USDT',
                price: 65000,
                change24h: 0,
                volume24h: 0,
                timestamp: Date.now()
            },
            indicators: {
                rsi: 50,
                macd: 0,
                macdSignal: 0,
                sma20: 0,
                sma50: 0,
                bb: { upper: 0, middle: 0, lower: 0 }
            },
            performance: {
                totalTrades: 0,
                profitableTrades: 0,
                winRate: 0,
                totalProfit: 0,
                dailyPnL: 0,
                maxDrawdown: 0,
                sharpeRatio: 0,
                bestTrade: 0,
                worstTrade: 0,
                avgProfit: 0,
                avgLoss: 0
            },
            config: {
                maxPositionSize: 5,
                stopLoss: 2,
                takeProfit: 4,
                rsiOverbought: 70,
                rsiOversold: 30
            },
            logs: []
        };

        this.setupExpress();
        this.setupWebSocket();
        this.startDataSimulation();
        this.startPerformanceTracking();
    }

    setupExpress() {
        // Middleware
        this.app.use(cors());
        this.app.use(express.json());
        this.app.use(express.static('.'));

        // Serve the enhanced dashboard
        this.app.get('/', (req, res) => {
            res.sendFile(path.join(__dirname, 'advanced-trading-dashboard.html'));
        });

        this.app.get('/dashboard', (req, res) => {
            res.sendFile(path.join(__dirname, 'advanced-trading-dashboard.html'));
        });

        // API Routes
        this.setupAPIRoutes();

        // Error handling
        this.app.use((err, req, res, next) => {
            console.error('Express error:', err);
            res.status(500).json({ 
                success: false, 
                error: 'Internal server error',
                message: err.message 
            });
        });
    }

    setupAPIRoutes() {
        // System Status
        this.app.get('/api/status', (req, res) => {
            res.json({
                success: true,
                data: {
                    status: this.tradingData.status,
                    uptime: process.uptime(),
                    memory: process.memoryUsage(),
                    timestamp: new Date().toISOString(),
                    version: '2.0.0',
                    features: ['WebSocket', 'Real-time', 'Advanced Analytics']
                }
            });
        });

        // Get all trading data
        this.app.get('/api/data', (req, res) => {
            res.json({
                success: true,
                data: {
                    ...this.tradingData,
                    positions: Array.from(this.tradingData.positions.values()),
                    timestamp: new Date().toISOString()
                }
            });
        });

        // Market data
        this.app.get('/api/market', (req, res) => {
            res.json({
                success: true,
                data: this.tradingData.marketData
            });
        });

        // Performance metrics
        this.app.get('/api/performance', (req, res) => {
            res.json({
                success: true,
                data: this.tradingData.performance
            });
        });

        // Positions
        this.app.get('/api/positions', (req, res) => {
            res.json({
                success: true,
                data: Array.from(this.tradingData.positions.values())
            });
        });

        // Trade history
        this.app.get('/api/trades', (req, res) => {
            const { limit = 50, offset = 0 } = req.query;
            const trades = this.tradingData.trades
                .slice(parseInt(offset), parseInt(offset) + parseInt(limit));
            
            res.json({
                success: true,
                data: trades,
                total: this.tradingData.trades.length
            });
        });

        // Logs
        this.app.get('/api/logs', (req, res) => {
            const { limit = 100, level } = req.query;
            let logs = this.tradingData.logs;
            
            if (level) {
                logs = logs.filter(log => log.level === level.toUpperCase());
            }
            
            res.json({
                success: true,
                data: logs.slice(-parseInt(limit))
            });
        });

        // Bot Control
        this.app.post('/api/control/:action', (req, res) => {
            const { action } = req.params;
            const result = this.handleBotControl(action, req.body);
            
            res.json(result);
        });

        // Configuration
        this.app.get('/api/config', (req, res) => {
            res.json({
                success: true,
                data: this.tradingData.config
            });
        });

        this.app.put('/api/config', (req, res) => {
            try {
                this.tradingData.config = { ...this.tradingData.config, ...req.body };
                
                this.broadcastToClients({
                    type: 'configUpdate',
                    data: this.tradingData.config
                });

                this.addLog('⚙️ Configuration updated', 'INFO');
                
                res.json({
                    success: true,
                    data: this.tradingData.config
                });
            } catch (error) {
                res.status(400).json({
                    success: false,
                    error: 'Invalid configuration',
                    message: error.message
                });
            }
        });

        // Analytics
        this.app.get('/api/analytics', (req, res) => {
            const analytics = this.generateAnalytics();
            res.json({
                success: true,
                data: analytics
            });
        });

        // Backtest (mock implementation)
        this.app.post('/api/backtest', (req, res) => {
            const { startDate, endDate, strategy } = req.body;
            
            // Mock backtest results
            const backtestResult = {
                period: { start: startDate, end: endDate },
                strategy: strategy,
                results: {
                    totalReturn: 15.5,
                    maxDrawdown: -8.2,
                    sharpeRatio: 1.34,
                    winRate: 62.5,
                    totalTrades: 48,
                    profitFactor: 1.28
                },
                equity: this.generateMockEquityCurve(),
                trades: this.generateMockBacktestTrades()
            };
            
            res.json({
                success: true,
                data: backtestResult
            });
        });

        // Export data
        this.app.get('/api/export/:type', async (req, res) => {
            const { type } = req.params;
            
            try {
                let data;
                let filename;
                
                switch (type) {
                    case 'trades':
                        data = this.tradingData.trades;
                        filename = `trades_${new Date().toISOString().split('T')[0]}.json`;
                        break;
                    case 'performance':
                        data = this.tradingData.performance;
                        filename = `performance_${new Date().toISOString().split('T')[0]}.json`;
                        break;
                    case 'logs':
                        data = this.tradingData.logs;
                        filename = `logs_${new Date().toISOString().split('T')[0]}.json`;
                        break;
                    default:
                        return res.status(400).json({ success: false, error: 'Invalid export type' });
                }
                
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
                res.json(data);
                
            } catch (error) {
                res.status(500).json({
                    success: false,
                    error: 'Export failed',
                    message: error.message
                });
            }
        });
    }

    setupWebSocket() {
        this.wss.on('connection', (ws, req) => {
            this.clients.add(ws);
            console.log(`📱 New WebSocket client connected from ${req.socket.remoteAddress}`);
            
            // Send initial data
            ws.send(JSON.stringify({
                type: 'initial',
                data: {
                    ...this.tradingData,
                    positions: Array.from(this.tradingData.positions.values()),
                    timestamp: new Date().toISOString()
                }
            }));

            // Handle client messages
            ws.on('message', (message) => {
                try {
                    const data = JSON.parse(message);
                    this.handleWebSocketMessage(ws, data);
                } catch (error) {
                    console.error('WebSocket message error:', error);
                }
            });

            ws.on('close', () => {
                this.clients.delete(ws);
                console.log('📱 WebSocket client disconnected');
            });

            ws.on('error', (error) => {
                console.error('WebSocket error:', error);
                this.clients.delete(ws);
            });

            // Send ping every 30 seconds to keep connection alive
            const pingInterval = setInterval(() => {
                if (ws.readyState === WebSocket.OPEN) {
                    ws.ping();
                } else {
                    clearInterval(pingInterval);
                }
            }, 30000);
        });

        console.log(`🌐 WebSocket server started on port ${this.wsPort}`);
    }

    handleWebSocketMessage(ws, message) {
        switch (message.type) {
            case 'subscribe':
                // Handle subscription to specific data streams
                ws.subscriptions = message.data || [];
                break;
                
            case 'control':
                const result = this.handleBotControl(message.action, message.data);
                ws.send(JSON.stringify({
                    type: 'controlResult',
                    data: result
                }));
                break;
                
            case 'ping':
                ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
                break;
                
            default:
                console.log('Unknown WebSocket message type:', message.type);
        }
    }

    handleBotControl(action, data = {}) {
        switch (action.toLowerCase()) {
            case 'start':
                this.tradingData.status = 'RUNNING';
                this.addLog('🚀 Trading bot started', 'SUCCESS');
                this.broadcastStatusUpdate('RUNNING');
                return { success: true, message: 'Bot started successfully' };
                
            case 'stop':
                this.tradingData.status = 'STOPPED';
                this.addLog('🛑 Trading bot stopped', 'WARNING');
                this.broadcastStatusUpdate('STOPPED');
                return { success: true, message: 'Bot stopped successfully' };
                
            case 'pause':
                this.tradingData.status = 'PAUSED';
                this.addLog('⏸️ Trading bot paused', 'INFO');
                this.broadcastStatusUpdate('PAUSED');
                return { success: true, message: 'Bot paused successfully' };
                
            case 'resume':
                this.tradingData.status = 'RUNNING';
                this.addLog('▶️ Trading bot resumed', 'INFO');
                this.broadcastStatusUpdate('RUNNING');
                return { success: true, message: 'Bot resumed successfully' };
                
            case 'reset':
                this.resetTradingData();
                this.addLog('🔄 Trading data reset', 'INFO');
                return { success: true, message: 'Trading data reset successfully' };
                
            default:
                return { success: false, error: 'Invalid action', message: `Unknown action: ${action}` };
        }
    }

    startDataSimulation() {
        // Market data simulation
        setInterval(() => {
            this.updateMarketData();
        }, 2000);

        // Trading signals simulation
        setInterval(() => {
            if (this.tradingData.status === 'RUNNING') {
                this.generateTradingSignal();
            }
        }, 10000);

        // Position updates
        setInterval(() => {
            this.updatePositions();
        }, 5000);
    }

    updateMarketData() {
        const basePrice = 65000;
        const volatility = 0.02;
        
        // Simulate price movement
        const change = (Math.random() - 0.5) * volatility * basePrice;
        this.tradingData.marketData.price = Math.max(30000, this.tradingData.marketData.price + change);
        
        // Update indicators
        this.tradingData.indicators.rsi = Math.max(0, Math.min(100, 
            this.tradingData.indicators.rsi + (Math.random() - 0.5) * 10));
        
        this.tradingData.indicators.macd += (Math.random() - 0.5) * 0.01;
        this.tradingData.indicators.macdSignal += (Math.random() - 0.5) * 0.008;
        
        this.tradingData.indicators.sma20 = this.tradingData.marketData.price * (0.98 + Math.random() * 0.04);
        this.tradingData.indicators.sma50 = this.tradingData.marketData.price * (0.95 + Math.random() * 0.1);
        
        // Calculate 24h change
        this.tradingData.marketData.change24h = ((this.tradingData.marketData.price - basePrice) / basePrice) * 100;
        
        this.tradingData.marketData.volume24h = 150000000 + Math.random() * 50000000;
        this.tradingData.marketData.timestamp = Date.now();

        // Broadcast market update
        this.broadcastToClients({
            type: 'marketData',
            data: this.tradingData.marketData
        });

        this.broadcastToClients({
            type: 'indicators',
            data: this.tradingData.indicators
        });
    }

    generateTradingSignal() {
        const indicators = this.tradingData.indicators;
        let bullishSignals = 0;
        let bearishSignals = 0;

        // RSI signals
        if (indicators.rsi < this.tradingData.config.rsiOversold) bullishSignals++;
        if (indicators.rsi > this.tradingData.config.rsiOverbought) bearishSignals++;

        // MACD signals
        if (indicators.macd > indicators.macdSignal) bullishSignals++;
        if (indicators.macd < indicators.macdSignal) bearishSignals++;

        // Price vs SMA
        if (this.tradingData.marketData.price > indicators.sma20) bullishSignals++;
        if (this.tradingData.marketData.price < indicators.sma20) bearishSignals++;

        const confidence = Math.max(bullishSignals, bearishSignals) / 3;
        let action = 'HOLD';

        if (bullishSignals > bearishSignals && confidence > 0.6) {
            action = 'BUY';
        } else if (bearishSignals > bullishSignals && confidence > 0.6) {
            action = 'SELL';
        }

        const signal = {
            action,
            confidence,
            bullishSignals,
            bearishSignals,
            timestamp: Date.now(),
            price: this.tradingData.marketData.price
        };

        this.tradingData.signals.push(signal);
        
        // Keep only last 100 signals
        if (this.tradingData.signals.length > 100) {
            this.tradingData.signals = this.tradingData.signals.slice(-100);
        }

        // Execute trade if confidence is high enough
        if (action !== 'HOLD' && confidence > 0.7) {
            this.executeTrade(signal);
        }

        this.broadcastToClients({
            type: 'signal',
            data: signal
        });
    }

    executeTrade(signal) {
        const price = this.tradingData.marketData.price;
        const positionSize = this.tradingData.balance * (this.tradingData.config.maxPositionSize / 100);
        const quantity = positionSize / price;

        if (signal.action === 'BUY' && this.tradingData.balance >= positionSize) {
            // Create buy position
            const position = {
                id: `pos_${Date.now()}`,
                symbol: this.tradingData.marketData.symbol,
                side: 'BUY',
                size: quantity,
                entryPrice: price,
                currentPrice: price,
                timestamp: Date.now(),
                stopLoss: price * (1 - this.tradingData.config.stopLoss / 100),
                takeProfit: price * (1 + this.tradingData.config.takeProfit / 100),
                pnl: 0,
                pnlPercent: 0
            };

            this.tradingData.positions.set(position.id, position);
            this.tradingData.balance -= positionSize;
            this.addLog(`🟢 BUY executed: ${quantity.toFixed(6)} at $${price.toFixed(2)}`, 'SUCCESS');
            
            // Add to trade history
            this.tradingData.trades.push({
                id: `trade_${Date.now()}`,
                type: 'OPEN',
                position: position,
                timestamp: Date.now()
            });

        } else if (signal.action === 'SELL' && this.tradingData.positions.size > 0) {
            // Close oldest position
            const positions = Array.from(this.tradingData.positions.values());
            const position = positions[0];
            
            if (position) {
                this.closePosition(position, 'SIGNAL');
            }
        }

        this.updatePerformanceMetrics();
    }

    updatePositions() {
        const currentPrice = this.tradingData.marketData.price;
        
        for (const [id, position] of this.tradingData.positions) {
            position.currentPrice = currentPrice;
            
            if (position.side === 'BUY') {
                position.pnl = (currentPrice - position.entryPrice) * position.size;
            } else {
                position.pnl = (position.entryPrice - currentPrice) * position.size;
            }
            
            position.pnlPercent = (position.pnl / (position.entryPrice * position.size)) * 100;

            // Check stop loss and take profit
            if ((position.side === 'BUY' && currentPrice <= position.stopLoss) ||
                (position.side === 'SELL' && currentPrice >= position.stopLoss)) {
                this.closePosition(position, 'STOP_LOSS');
            } else if ((position.side === 'BUY' && currentPrice >= position.takeProfit) ||
                      (position.side === 'SELL' && currentPrice <= position.takeProfit)) {
                this.closePosition(position, 'TAKE_PROFIT');
            }
        }

        // Broadcast position updates
        this.broadcastToClients({
            type: 'positions',
            data: Array.from(this.tradingData.positions.values())
        });
    }

    closePosition(position, reason) {
        const pnl = position.pnl;
        this.tradingData.balance += (position.entryPrice + pnl) * position.size / position.entryPrice;
        
        // Remove from positions
        this.tradingData.positions.delete(position.id);
        
        // Add to trade history
        this.tradingData.trades.push({
            id: `trade_${Date.now()}`,
            type: 'CLOSE',
            position: position,
            reason: reason,
            pnl: pnl,
            timestamp: Date.now()
        });

        this.addLog(`🔴 Position closed: ${position.side} ${position.symbol} | P&L: $${pnl.toFixed(2)} | Reason: ${reason}`, 
                   pnl > 0 ? 'SUCCESS' : 'WARNING');

        this.updatePerformanceMetrics();

        this.broadcastToClients({
            type: 'positionClosed',
            data: { position, reason, pnl }
        });
    }

    updatePerformanceMetrics() {
        const perf = this.tradingData.performance;
        
        perf.totalTrades = this.tradingData.trades.length;
        perf.dailyPnL = this.tradingData.balance - this.tradingData.initialBalance;
        
        // Calculate win rate and other metrics from trades
        const closedTrades = this.tradingData.trades.filter(t => t.type === 'CLOSE');
        const profitableTrades = closedTrades.filter(t => t.pnl > 0);
        
        perf.profitableTrades = profitableTrades.length;
        perf.winRate = closedTrades.length > 0 ? (profitableTrades.length / closedTrades.length) * 100 : 0;
        
        if (closedTrades.length > 0) {
            const profits = profitableTrades.map(t => t.pnl);
            const losses = closedTrades.filter(t => t.pnl <= 0).map(t => t.pnl);
            
            perf.bestTrade = profits.length > 0 ? Math.max(...profits) : 0;
            perf.worstTrade = losses.length > 0 ? Math.min(...losses) : 0;
            perf.avgProfit = profits.length > 0 ? profits.reduce((a, b) => a + b, 0) / profits.length : 0;
            perf.avgLoss = losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / losses.length : 0;
            perf.totalProfit = closedTrades.reduce((sum, trade) => sum + trade.pnl, 0);
        }

        // Calculate Sharpe ratio (simplified)
        if (closedTrades.length > 10) {
            const returns = closedTrades.map(t => t.pnl / (t.position.entryPrice * t.position.size));
            const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
            const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
            const stdDev = Math.sqrt(variance);
            perf.sharpeRatio = stdDev > 0 ? avgReturn / stdDev : 0;
        }

        // Calculate max drawdown
        perf.maxDrawdown = Math.min(0, (this.tradingData.balance - this.tradingData.initialBalance) / this.tradingData.initialBalance * 100);

        this.broadcastToClients({
            type: 'performance',
            data: perf
        });
    }

    startPerformanceTracking() {
        setInterval(() => {
            this.updatePerformanceMetrics();
        }, 30000); // Update every 30 seconds
    }

    generateAnalytics() {
        const trades = this.tradingData.trades;
        const positions = Array.from(this.tradingData.positions.values());
        
        return {
            tradingFrequency: {
                daily: this.calculateTradingFrequency('day'),
                weekly: this.calculateTradingFrequency('week'),
                monthly: this.calculateTradingFrequency('month')
            },
            riskMetrics: {
                valueAtRisk: this.calculateVaR(),
                expectedShortfall: this.calculateES(),
                maxDrawdown: this.tradingData.performance.maxDrawdown,
                volatility: this.calculatePortfolioVolatility()
            },
            signalAccuracy: {
                buyAccuracy: this.calculateSignalAccuracy('BUY'),
                sellAccuracy: this.calculateSignalAccuracy('SELL'),
                overallAccuracy: this.tradingData.performance.winRate
            },
            timeAnalysis: {
                avgHoldingPeriod: this.calculateAvgHoldingPeriod(),
                bestTimeToTrade: this.findBestTradingHours(),
                worstTimeToTrade: this.findWorstTradingHours()
            }
        };
    }

    calculateTradingFrequency(period) {
        // Mock implementation
        const frequencies = {
            day: Math.floor(Math.random() * 10) + 1,
            week: Math.floor(Math.random() * 50) + 10,
            month: Math.floor(Math.random() * 200) + 50
        };
        return frequencies[period] || 0;
    }

    calculateVaR() {
        // Mock Value at Risk calculation (95% confidence)
        return -(this.tradingData.balance * 0.05);
    }

    calculateES() {
        // Mock Expected Shortfall
        return -(this.tradingData.balance * 0.08);
    }

    calculatePortfolioVolatility() {
        // Mock volatility calculation
        return Math.random() * 0.3 + 0.1; // 10-40%
    }

    calculateSignalAccuracy(side) {
        const signals = this.tradingData.signals.filter(s => s.action === side);
        return signals.length > 0 ? Math.random() * 40 + 50 : 0; // 50-90%
    }

    calculateAvgHoldingPeriod() {
        // Mock average holding period in hours
        return Math.random() * 24 + 1;
    }

    findBestTradingHours() {
        return ['09:00', '14:00', '20:00']; // Mock best hours
    }

    findWorstTradingHours() {
        return ['02:00', '06:00', '23:00']; // Mock worst hours
    }

    generateMockEquityCurve() {
        const points = [];
        let value = 1000;
        
        for (let i = 0; i < 100; i++) {
            value += (Math.random() - 0.4) * 20;
            points.push({
                timestamp: Date.now() - (100 - i) * 24 * 60 * 60 * 1000,
                value: Math.max(800, value)
            });
        }
        
        return points;
    }

    generateMockBacktestTrades() {
        const trades = [];
        
        for (let i = 0; i < 20; i++) {
            trades.push({
                id: `bt_${i}`,
                timestamp: Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
                side: Math.random() > 0.5 ? 'BUY' : 'SELL',
                price: 60000 + Math.random() * 10000,
                size: Math.random() * 0.1,
                pnl: (Math.random() - 0.4) * 100
            });
        }
        
        return trades;
    }

    addLog(message, level = 'INFO') {
        const logEntry = {
            timestamp: new Date().toISOString(),
            level,
            message
        };
        
        this.tradingData.logs.push(logEntry);
        
        // Keep only last 1000 logs
        if (this.tradingData.logs.length > 1000) {
            this.tradingData.logs = this.tradingData.logs.slice(-1000);
        }
        
        console.log(`[${logEntry.timestamp}] [${level}] ${message}`);
        
        this.broadcastToClients({
            type: 'log',
            data: logEntry
        });
    }

    broadcastToClients(message) {
        const data = JSON.stringify(message);
        this.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                try {
                    client.send(data);
                } catch (error) {
                    console.error('Error broadcasting to client:', error);
                    this.clients.delete(client);
                }
            }
        });
    }

    broadcastStatusUpdate(status) {
        this.broadcastToClients({
            type: 'statusUpdate',
            data: { status, timestamp: new Date().toISOString() }
        });
    }

    resetTradingData() {
        this.tradingData.balance = this.tradingData.initialBalance;
        this.tradingData.positions.clear();
        this.tradingData.trades = [];
        this.tradingData.performance = {
            totalTrades: 0,
            profitableTrades: 0,
            winRate: 0,
            totalProfit: 0,
            dailyPnL: 0,
            maxDrawdown: 0,
            sharpeRatio: 0,
            bestTrade: 0,
            worstTrade: 0,
            avgProfit: 0,
            avgLoss: 0
        };
        
        this.broadcastToClients({
            type: 'dataReset',
            data: { message: 'Trading data has been reset' }
        });
    }

    start() {
        this.server.listen(this.port, () => {
            console.log('🚀 Enhanced Trading Dashboard Server Started');
            console.log('═══════════════════════════════════════════');
            console.log(`📊 Dashboard: http://localhost:${this.port}`);
            console.log(`🌐 API: http://localhost:${this.port}/api`);
            console.log(`🔌 WebSocket: ws://localhost:${this.wsPort}`);
            console.log('');
            console.log('🎯 Available Features:');
            console.log('- Professional trading dashboard');
            console.log('- Real-time WebSocket updates');
            console.log('- Advanced analytics and metrics');
            console.log('- REST API for all data');
            console.log('- Performance tracking');
            console.log('- Risk management tools');
            console.log('- Export capabilities');
            console.log('- Backtest simulation');
            console.log('');
            console.log('📚 API Endpoints:');
            console.log('- GET /api/status - System status');
            console.log('- GET /api/data - All trading data');
            console.log('- GET /api/performance - Performance metrics');
            console.log('- POST /api/control/:action - Bot control');
            console.log('- GET /api/analytics - Advanced analytics');
            console.log('- POST /api/backtest - Run backtest');
            console.log('');
            console.log('✨ Open your browser and experience professional trading!');
        });

        // Initial logs
        this.addLog('🌟 Enhanced Trading Dashboard Server started', 'SUCCESS');
        this.addLog('📡 WebSocket server ready for real-time updates', 'INFO');
        this.addLog('🎛️ Professional trading interface loaded', 'INFO');
    }

    stop() {
        this.server.close(() => {
            console.log('🛑 Dashboard server stopped');
        });
        
        this.wss.close(() => {
            console.log('🛑 WebSocket server stopped');
        });
    }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\\n🛑 Shutting down Enhanced Dashboard Server...');
    if (global.dashboardServer) {
        global.dashboardServer.stop();
    }
    process.exit(0);
});

// Main execution
if (require.main === module) {
    const server = new EnhancedDashboardServer(3000, 8080);
    global.dashboardServer = server;
    server.start();
}

module.exports = EnhancedDashboardServer;