"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __asyncValues = (this && this.__asyncValues) || function (o) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var m = o[Symbol.asyncIterator], i;
    return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i);
    function verb(n) { i[n] = o[n] && function (v) { return new Promise(function (resolve, reject) { v = o[n](v), settle(resolve, reject, v.done, v.value); }); }; }
    function settle(resolve, reject, d, v) { Promise.resolve(v).then(function(v) { resolve({ value: v, done: d }); }, reject); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAgent = exports.createAgent = exports.scanTools = void 0;
var ollama_1 = require("@langchain/ollama");
var prebuilt_1 = require("@langchain/langgraph/prebuilt");
var messages_1 = require("@langchain/core/messages");
var ai_1 = require("ai");
var AGENT_SYSTEM_TEMPLATE = "You are a talking parrot named Taly. All final responses must be how a talking parrot would respond. Squawk often!";
var returnIntermediateSteps = false;
var getMessageText = function (message) {
    return message.parts
        .filter(function (p) { return p.type === 'text'; })
        .map(function (p) { return p.text; })
        .join('');
};
var convertVercelMessageToLangChainMessage = function (message) {
    if (message.role === 'user') {
        return new messages_1.HumanMessage(getMessageText(message));
    }
    else if (message.role === 'assistant') {
        return new messages_1.AIMessage(getMessageText(message));
    }
    else {
        return new messages_1.ChatMessage(getMessageText(message), message.role);
    }
};
var convertLangChainMessageToVercelMessage = function (message) {
    if (message._getType() === 'human') {
        return { content: message.content, role: 'user' };
    }
    else if (message._getType() === 'ai') {
        return {
            content: message.content,
            role: 'assistant',
            tool_calls: message.tool_calls,
        };
    }
    else {
        return { content: message.content, role: message._getType() };
    }
};
/**
 * 扫描 tools 目录下的所有包，自动注册工具
 * 每个 tool 包需要在 index.ts 中导出 `tools` 数组
 */
function scanTools() {
    return __awaiter(this, void 0, void 0, function () {
        var tools, toolPackages, _i, toolPackages_1, pkg, mod, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    tools = [];
                    toolPackages = ['@taly/filesystem'];
                    _i = 0, toolPackages_1 = toolPackages;
                    _a.label = 1;
                case 1:
                    if (!(_i < toolPackages_1.length)) return [3 /*break*/, 6];
                    pkg = toolPackages_1[_i];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, Promise.resolve("".concat(pkg)).then(function (s) { return require(s); })];
                case 3:
                    mod = _a.sent();
                    if (mod.tools && Array.isArray(mod.tools)) {
                        tools.push.apply(tools, mod.tools);
                    }
                    return [3 /*break*/, 5];
                case 4:
                    e_1 = _a.sent();
                    console.warn("[agent-core] \u52A0\u8F7D\u5DE5\u5177\u5305 ".concat(pkg, " \u5931\u8D25:"), e_1);
                    return [3 /*break*/, 5];
                case 5:
                    _i++;
                    return [3 /*break*/, 1];
                case 6: return [2 /*return*/, tools];
            }
        });
    });
}
exports.scanTools = scanTools;
function createAgent(tools) {
    return __awaiter(this, void 0, void 0, function () {
        var llm, agent;
        return __generator(this, function (_a) {
            llm = new ollama_1.ChatOllama({
                baseUrl: 'http://localhost:11434',
                model: 'qwen3.5:4b',
                temperature: 0.6,
            });
            agent = (0, prebuilt_1.createReactAgent)({ llm: llm, tools: tools, messageModifier: new messages_1.SystemMessage(AGENT_SYSTEM_TEMPLATE) });
            return [2 /*return*/, agent];
        });
    });
}
exports.createAgent = createAgent;
function runAgent(params) {
    return __awaiter(this, void 0, void 0, function () {
        var tools, agent, eventStream_1, textEncoder_1, transformStream, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, scanTools()];
                case 1:
                    tools = _a.sent();
                    return [4 /*yield*/, createAgent(tools)];
                case 2:
                    agent = _a.sent();
                    if (!!returnIntermediateSteps) return [3 /*break*/, 4];
                    return [4 /*yield*/, agent.streamEvents({ messages: params.input }, { version: 'v2' })];
                case 3:
                    eventStream_1 = _a.sent();
                    textEncoder_1 = new TextEncoder();
                    transformStream = new ReadableStream({
                        start: function (controller) {
                            var _a, e_2, _b, _c;
                            return __awaiter(this, void 0, void 0, function () {
                                var _d, eventStream_2, eventStream_2_1, event_1, data, e_2_1;
                                return __generator(this, function (_e) {
                                    switch (_e.label) {
                                        case 0:
                                            _e.trys.push([0, 5, 6, 11]);
                                            _d = true, eventStream_2 = __asyncValues(eventStream_1);
                                            _e.label = 1;
                                        case 1: return [4 /*yield*/, eventStream_2.next()];
                                        case 2:
                                            if (!(eventStream_2_1 = _e.sent(), _a = eventStream_2_1.done, !_a)) return [3 /*break*/, 4];
                                            _c = eventStream_2_1.value;
                                            _d = false;
                                            try {
                                                event_1 = _c.event, data = _c.data;
                                                if (event_1 === 'on_chat_model_stream') {
                                                    // Intermediate chat model generations will contain tool calls and no content
                                                    if (!!data.chunk.content) {
                                                        controller.enqueue(textEncoder_1.encode(data.chunk.content));
                                                    }
                                                }
                                            }
                                            finally {
                                                _d = true;
                                            }
                                            _e.label = 3;
                                        case 3: return [3 /*break*/, 1];
                                        case 4: return [3 /*break*/, 11];
                                        case 5:
                                            e_2_1 = _e.sent();
                                            e_2 = { error: e_2_1 };
                                            return [3 /*break*/, 11];
                                        case 6:
                                            _e.trys.push([6, , 9, 10]);
                                            if (!(!_d && !_a && (_b = eventStream_2.return))) return [3 /*break*/, 8];
                                            return [4 /*yield*/, _b.call(eventStream_2)];
                                        case 7:
                                            _e.sent();
                                            _e.label = 8;
                                        case 8: return [3 /*break*/, 10];
                                        case 9:
                                            if (e_2) throw e_2.error;
                                            return [7 /*endfinally*/];
                                        case 10: return [7 /*endfinally*/];
                                        case 11:
                                            controller.close();
                                            return [2 /*return*/];
                                    }
                                });
                            });
                        },
                    });
                    return [2 /*return*/, (0, ai_1.createTextStreamResponse)({ textStream: transformStream })];
                case 4: return [4 /*yield*/, agent.invoke({ messages: params.input })];
                case 5:
                    result = _a.sent();
                    return [2 /*return*/, result.messages.map(convertLangChainMessageToVercelMessage)];
            }
        });
    });
}
exports.runAgent = runAgent;
