/**
 * YAML 解析（带 YAMLObject 兼容层）
 * ---------------------------------------------------------------------------
 * 解析器本体参考 NeonFlash 的 editor/js/yaml.js 重写，相比旧实现支持：
 *   - 块标量      |  |-  |+  >  >-  >+
 *   - 单 / 双引号字符串（'' 与 \u \x 转义）
 *   - 行内注释     value  # comment
 *   - 流式集合     [a, b]   {a: 1}
 *   - 键值为空时跨行书写的普通标量（会自动折叠成一行）：
 *         itemFlag:
 *             HIDE_ENCHANTS
 *   - 序列元素为映射     - type: 'Cast'
 *   - 明确的错误提示（含行号）
 *
 * 与旧解析器保持一致的取值约定（编辑器内部一律按字符串处理配置）：
 *   - 整数 / 小数            解析为 Number
 *   - true / false / null    保持为字符串
 *   - 空值                   返回 ''
 *   - 列表中的标量            统一为字符串
 * 每个映射都会被转成 YAMLObject，以兼容 main.js 中的 instanceof 判断。
 */

/**
 * Represents a collection of YAML data (ConfigurationSection in Bukkit)
 */
function YAMLObject(key) { }

/**
 * Checks whether or not the YAML data contains a value under the given key
 *
 * @param {string} key - key of the value to check for
 *
 * @returns {boolean} true if contains the value, false otherwise
 */
YAMLObject.prototype.has = function(key)
{
	return this[key] !== undefined;
}

/**
 * Retrieves a value from the data
 *
 * @param {string} key   - key of the value to retrieve
 * @param {Object} value - default value to return if one isn't found
 *
 * @returns {string} the obtained value
 */
YAMLObject.prototype.get = function(key, value)
{
	return this.has(key) ? this[key] : value;
}

/**
 * 解析器本体（内部实现，不对外暴露）
 */
var YAML_IMPL = (function () {
	'use strict';

	var ESCAPES = {
		'0': '\0', a: '\x07', b: '\b', t: '\t', '\t': '\t', n: '\n',
		v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/',
		'\\': '\\', N: '\u0085', _: '\u00a0', L: '\u2028', P: '\u2029'
	};

	function parse(text) {
		var src = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
		var lines = src.split('\n');
		var pos = 0;

		function indentOf(line) {
			var n = 0;
			while (n < line.length && line.charAt(n) === ' ') n += 1;
			return n;
		}

		function isBlank(line) { return line.trim() === ''; }
		function isComment(line) { return line.trim().charAt(0) === '#'; }

		function skipNoise() {
			while (pos < lines.length && (isBlank(lines[pos]) || isComment(lines[pos]))) pos += 1;
		}

		function peek() {
			skipNoise();
			return pos < lines.length ? lines[pos] : null;
		}

		function isSeqItem(content) {
			return content === '-' || content.slice(0, 2) === '- ';
		}

		function err(msg) {
			return new Error('第 ' + (pos + 1) + ' 行：' + msg);
		}

		/* -- 标量 ---------------------------------------------------------- */

		function castPlain(raw) {
			var s = raw.trim();
			if (s === '') return '';
			if (/^[-+]?[0-9]+$/.test(s)) {
				var n = parseInt(s, 10);
				if (String(n) === s) return n;
			}
			if (/^[-+]?([0-9]*\.[0-9]+|[0-9]+\.[0-9]*)$/.test(s)) return parseFloat(s);
			return s;
		}

		function parseSingleQuoted(textToScan) {
			var out = '';
			for (var i = 1; i < textToScan.length; i += 1) {
				var ch = textToScan.charAt(i);
				if (ch === "'") {
					if (textToScan.charAt(i + 1) === "'") { out += "'"; i += 1; continue; }
					return { value: out, end: i + 1 };
				}
				out += ch;
			}
			throw err('单引号字符串没有闭合');
		}

		function parseDoubleQuoted(textToScan) {
			var out = '';
			for (var i = 1; i < textToScan.length; i += 1) {
				var ch = textToScan.charAt(i);
				if (ch === '"') return { value: out, end: i + 1 };
				if (ch === '\\') {
					var nxt = textToScan.charAt(i + 1);
					if (nxt === 'u') { out += String.fromCharCode(parseInt(textToScan.substr(i + 2, 4), 16)); i += 5; continue; }
					if (nxt === 'x') { out += String.fromCharCode(parseInt(textToScan.substr(i + 2, 2), 16)); i += 3; continue; }
					out += (ESCAPES[nxt] !== undefined ? ESCAPES[nxt] : nxt);
					i += 1;
					continue;
				}
				out += ch;
			}
			throw err('双引号字符串没有闭合');
		}

		/**
		 * 读取一个标量 token。
		 * ctx: 'block'（值占满整行，遇到 " #" 视为注释结束）
		 *      'flow'（遇到 , ] } 结束）
		 *      'flowKey'（额外遇到 : 结束）
		 */
		function readToken(textToScan, start, ctx) {
			var i = start;
			while (i < textToScan.length && (textToScan.charAt(i) === ' ' || textToScan.charAt(i) === '\t')) i += 1;
			var ch = textToScan.charAt(i);
			if (ch === "'") { var sq = parseSingleQuoted(textToScan.slice(i)); return { value: sq.value, end: i + sq.end }; }
			if (ch === '"') { var dq = parseDoubleQuoted(textToScan.slice(i)); return { value: dq.value, end: i + dq.end }; }
			var out = '';
			while (i < textToScan.length) {
				var c = textToScan.charAt(i);
				if (ctx === 'flow' && (c === ',' || c === ']' || c === '}')) break;
				if (ctx === 'flowKey' && (c === ',' || c === ']' || c === '}' || c === ':')) break;
				if (ctx === 'block' && c === '#' && (i === 0 || /\s/.test(textToScan.charAt(i - 1)))) break;
				out += c;
				i += 1;
			}
			return { value: castPlain(out), end: i };
		}

		function tryParseFlow(textToScan) {
			var i = 0;

			function ws() { while (i < textToScan.length && /\s/.test(textToScan.charAt(i))) i += 1; }

			function value() {
				ws();
				var c = textToScan.charAt(i);
				if (c === '[') {
					i += 1;
					var arr = [];
					ws();
					if (textToScan.charAt(i) === ']') { i += 1; return arr; }
					for (;;) {
						arr.push(value());
						ws();
						if (textToScan.charAt(i) === ',') {
							i += 1;
							ws();
							if (textToScan.charAt(i) === ']') { i += 1; return arr; }
							continue;
						}
						if (textToScan.charAt(i) === ']') { i += 1; return arr; }
						throw new Error('flow 序列解析失败');
					}
				}
				if (c === '{') {
					i += 1;
					var obj = {};
					ws();
					if (textToScan.charAt(i) === '}') { i += 1; return obj; }
					for (;;) {
						ws();
						var kt = readToken(textToScan, i, 'flowKey');
						i = kt.end;
						ws();
						if (textToScan.charAt(i) !== ':') throw new Error('flow 映射缺少冒号');
						i += 1;
						obj[String(kt.value)] = value();
						ws();
						if (textToScan.charAt(i) === ',') {
							i += 1;
							ws();
							if (textToScan.charAt(i) === '}') { i += 1; return obj; }
							continue;
						}
						if (textToScan.charAt(i) === '}') { i += 1; return obj; }
						throw new Error('flow 映射解析失败');
					}
				}
				var tok = readToken(textToScan, i, 'flow');
				i = tok.end;
				return tok.value;
			}

			try {
				var result = value();
				ws();
				var rest = textToScan.slice(i).trim();
				if (rest !== '' && rest.charAt(0) !== '#') return undefined;
				return result;
			} catch (e) {
				return undefined;
			}
		}

		function parseBlockValue(raw) {
			var t = raw.trim();
			if (t === '') return null;
			var first = t.charAt(0);
			if (first === '[' || first === '{') {
				var flow = tryParseFlow(t);
				if (flow !== undefined) return flow;
			}
			return readToken(t, 0, 'block').value;
		}

		/* -- 块标量 -------------------------------------------------------- */

		function blockScalarHeader(raw) {
			var head = raw.trim().replace(/\s+#.*$/, '');
			var m = /^([|>])([+-]?)([1-9]?)$/.exec(head);
			if (!m) return null;
			return { style: m[1], chomp: m[2], explicit: m[3] };
		}

		function readBlockScalar(header, parentIndent) {
			var rows = [];
			var base = -1;
			while (pos < lines.length) {
				var line = lines[pos];
				if (line.trim() === '') { rows.push(null); pos += 1; continue; }
				var ind = indentOf(line);
				if (ind <= parentIndent) break;
				if (base < 0) base = header.explicit ? parentIndent + parseInt(header.explicit, 10) : ind;
				if (ind < base) break;
				rows.push(line.slice(base));
				pos += 1;
			}
			while (rows.length && rows[rows.length - 1] === null) rows.pop();
			var text = rows.map(function (r) { return r === null ? '' : r; }).join('\n');
			if (header.style === '>') text = text.replace(/([^\n])\n([^\n])/g, '$1 $2');
			if (header.chomp === '-') text = text.replace(/\n+$/, '');
			else if (header.chomp === '+') text = text + '\n';
			else text = text.replace(/\n+$/, '') + '\n';
			return text;
		}

		/* -- 结构 ---------------------------------------------------------- */

		function splitKeyValue(content) {
			var quote = null;
			for (var i = 0; i < content.length; i += 1) {
				var ch = content.charAt(i);
				if (quote) {
					if (quote === "'" && ch === "'") {
						if (content.charAt(i + 1) === "'") i += 1;
						else quote = null;
					} else if (quote === '"' && ch === '\\') {
						i += 1;
					} else if (quote === '"' && ch === '"') {
						quote = null;
					}
					continue;
				}
				if (ch === "'" || ch === '"') { quote = ch; continue; }
				if (ch === '#' && (i === 0 || /\s/.test(content.charAt(i - 1)))) return null;
				if (ch === ':') {
					var next = content.charAt(i + 1);
					if (next === '' || next === ' ' || next === '\t') {
						var rawKey = content.slice(0, i).trim();
						var key = rawKey;
						if (rawKey.charAt(0) === "'" || rawKey.charAt(0) === '"') {
							key = parseBlockValue(rawKey);
						}
						return { key: String(key), value: content.slice(i + 1).trim() };
					}
				}
			}
			return null;
		}

		/**
		 * 键的值为空、而下一行是更深缩进的普通文本（既不是 "键: 值" 也不是序列）时，
		 * YAML 会把它当作可跨行的普通标量（折叠为一行），例如：
		 *   itemFlag:
		 *       HIDE_ENCHANTS
		 */
		function readPlainMultiline(keyIndent) {
			var parts = [];
			for (;;) {
				var line = peek();
				if (line === null) break;
				var ind = indentOf(line);
				if (ind <= keyIndent) break;
				var content = line.slice(ind);
				if (isSeqItem(content) || splitKeyValue(content)) break;
				parts.push(content.trim());
				pos += 1;
			}
			return parseBlockValue(parts.join(' '));
		}

		function assignKey(target, key, rawValue, keyIndent) {
			// 值整行都是行内注释（"键: # 说明"）时按空值处理，子内容在下一行
			if (rawValue !== '' && rawValue.charAt(0) === '#') rawValue = '';

			if (rawValue === '') {
				var next = peek();
				if (next === null) { target[key] = null; return; }
				var ni = indentOf(next);
				var nc = next.slice(ni);
				if (ni > keyIndent) {
					if (isSeqItem(nc)) { target[key] = parseSequence(ni); return; }
					if (splitKeyValue(nc)) { target[key] = parseMapping(ni); return; }
					target[key] = readPlainMultiline(keyIndent);
					return;
				}
				if (ni === keyIndent && isSeqItem(nc)) { target[key] = parseSequence(ni); return; }
				target[key] = null;
				return;
			}
			var header = blockScalarHeader(rawValue);
			if (header) { target[key] = readBlockScalar(header, keyIndent); return; }
			target[key] = parseBlockValue(rawValue);
		}

		function parseMapping(indent) {
			var obj = {};
			for (;;) {
				var line = peek();
				if (line === null) break;
				var ind = indentOf(line);
				if (ind < indent) break;
				var content = line.slice(ind);
				if (ind > indent) throw err('缩进不正确：' + content);
				if (isSeqItem(content)) break;
				var kv = splitKeyValue(content);
				if (!kv) throw err('无法解析为 "键: 值" → ' + content);
				pos += 1;
				assignKey(obj, kv.key, kv.value, ind);
			}
			return obj;
		}

		function parseSequence(indent) {
			var arr = [];
			for (;;) {
				var line = peek();
				if (line === null) break;
				var ind = indentOf(line);
				var content = line.slice(ind);
				if (ind !== indent || !isSeqItem(content)) break;
				pos += 1;
				var rest = content.length > 1 ? content.slice(2) : '';
				var trimmed = rest.trim();
				if (trimmed === '') {
					var next = peek();
					if (next !== null && indentOf(next) > ind) arr.push(parseNode(indentOf(next)));
					else arr.push(null);
					continue;
				}
				var header = blockScalarHeader(trimmed);
				if (header) { arr.push(readBlockScalar(header, ind)); continue; }
				var kv = splitKeyValue(rest);
				if (kv) {
					var item = {};
					assignKey(item, kv.key, kv.value, ind + 2);
					var cont = peek();
					if (cont !== null && indentOf(cont) > ind) {
						var contInd = indentOf(cont);
						var more = parseMapping(contInd);
						Object.keys(more).forEach(function (k) { item[k] = more[k]; });
					}
					arr.push(item);
					continue;
				}
				arr.push(parseBlockValue(rest));
			}
			return arr;
		}

		function parseNode(minIndent) {
			var line = peek();
			if (line === null) return null;
			var ind = indentOf(line);
			if (ind < minIndent) return null;
			var content = line.slice(ind);
			if (isSeqItem(content)) return parseSequence(ind);
			return parseMapping(ind);
		}

		skipNoise();
		if (pos >= lines.length) return {};
		var result = parseNode(indentOf(lines[pos]));
		skipNoise();
		if (pos < lines.length) {
			throw err('存在无法归属的内容 → ' + lines[pos].trim());
		}
		return result;
	}

	return { parse: parse };
})();

/**
 * 单个标量归一化：与旧解析器一致，布尔 / 空值不参与类型推断
 */
function normalizeYamlScalar(value)
{
	if (value === null || value === undefined) return '';
	if (typeof value === 'boolean') return value ? 'true' : 'false';
	return value;
}

/**
 * 把解析结果转换为 YAMLObject 树
 *
 * @param {Object} value  - 原始解析结果
 * @param {boolean} inList - 是否位于列表中（列表项统一转字符串）
 */
function convertYamlValue(value, inList)
{
	if (Array.isArray(value))
	{
		var list = [];
		for (var i = 0; i < value.length; i++)
		{
			list.push(convertYamlValue(value[i], true));
		}
		return list;
	}

	if (value !== null && typeof value === 'object')
	{
		var data = new YAMLObject();
		for (var key in value)
		{
			if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
			data[key] = convertYamlValue(value[key], false);
		}
		return data;
	}

	var scalar = normalizeYamlScalar(value);
	if (inList && typeof scalar === 'number') return String(scalar);
	return scalar;
}

/**
 * Parses the YAML data string
 *
 * @param {string} text - the YAML data string
 *
 * @returns {YAMLObject} the parsed data（解析失败时返回空对象并提示）
 */
function parseYAML(text)
{
	var parsed;
	try
	{
		parsed = YAML_IMPL.parse(text);
	}
	catch (err)
	{
		if (typeof toast === 'function') toast('YAML 解析失败：' + err.message, 'warn');
		if (typeof console !== 'undefined' && console.warn) console.warn(err);
		return new YAMLObject();
	}

	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new YAMLObject();
	return convertYamlValue(parsed, false);
}

/* --------------------------------------------------------------------------
   YAML 序列化（新写入器）
   ---------------------------------------------------------------------------
   取代旧的字符串拼接写入：由数据对象生成规范的 YAML 文本。
   - 布尔值写成 true / false（不带引号）
   - 数字原样输出
   - 字符串仅在会被误判（数字 / 布尔 / 空值 / 含特殊字符）时加引号
   - 键名同理，仅在必要时加引号
   -------------------------------------------------------------------------- */

var YAML_BOOL_STRING_RE = /^(true|false)$/i;

/**
 * 字符串写成纯标量时是否会被 YAML 解析成非字符串（数字 / 布尔 / 空值）
 */
function yamlStringLooksTyped(text)
{
	if (/^[-+]?([0-9]+|[0-9]*\.[0-9]+|[0-9]+\.[0-9]*)([eE][-+]?[0-9]+)?$/.test(text)) return true;
	if (/^(true|false|yes|no|on|off|null|~)$/i.test(text)) return true;
	if (/^\.(inf|nan)/i.test(text)) return true;
	return false;
}

/**
 * 字符串作为纯标量写出时是否需要加引号
 */
function yamlScalarNeedsQuotes(text)
{
	if (text === '') return true;
	if (yamlStringLooksTyped(text)) return true;
	if (text !== text.trim()) return true;
	if (/^[!\[\]{},#&*?|>%@`'"]/.test(text)) return true;
	if (/^[-:]/.test(text) && (text.length === 1 || text.charAt(1) === ' ')) return true;
	if (text.indexOf(': ') >= 0 || text.indexOf(' #') >= 0) return true;
	if (/[\r\n\t]/.test(text)) return true;
	return false;
}

/**
 * 给字符串加引号：默认单引号（' 转义为 ''），含控制字符时改用双引号转义
 */
function yamlQuoteString(text)
{
	if (/[\r\n\t]/.test(text))
	{
		return '"' + text
			.replace(/\\/g, '\\\\')
			.replace(/"/g, '\\"')
			.replace(/\n/g, '\\n')
			.replace(/\r/g, '\\r')
			.replace(/\t/g, '\\t') + '"';
	}
	return "'" + text.replace(/'/g, "''") + "'";
}

/**
 * 把单个值格式化为 YAML 标量文本
 *
 * @param {Object} value - 布尔 / 数字 / 字符串
 * @returns {string} YAML 标量文本
 */
function formatYamlScalar(value)
{
	if (value === null || value === undefined) return 'null';
	if (typeof value === 'boolean') return value ? 'true' : 'false';
	if (typeof value === 'number') return String(value);
	var text = String(value);
	return yamlScalarNeedsQuotes(text) ? yamlQuoteString(text) : text;
}

/**
 * 格式化键名（必要时加引号）
 */
function formatYamlKey(key)
{
	var text = String(key);
	return yamlScalarNeedsQuotes(text) ? yamlQuoteString(text) : text;
}

/**
 * 把数据对象序列化为 YAML 文本（2 空格缩进）
 *
 * @param {Object} value  - 映射 / 数组 / 标量
 * @param {string} indent - 当前行缩进（内部递归用）
 * @returns {string} YAML 文本（每行均以 \n 结尾）
 */
function stringifyYAML(value, indent)
{
	if (indent === undefined) indent = '';

	if (Array.isArray(value))
	{
		var list = '';
		for (var i = 0; i < value.length; i++)
		{
			var item = value[i];
			if (item !== null && typeof item === 'object')
			{
				list += indent + '-\n' + stringifyYAML(item, indent + '  ');
			}
			else
			{
				list += indent + '- ' + formatYamlScalar(item) + '\n';
			}
		}
		return list;
	}

	if (value !== null && typeof value === 'object')
	{
		var out = '';
		for (var key in value)
		{
			if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
			var entry = value[key];
			if (entry !== null && typeof entry === 'object')
			{
				var nested = stringifyYAML(entry, indent + '  ');
				out += indent + formatYamlKey(key) + ':\n' + nested;
			}
			else
			{
				out += indent + formatYamlKey(key) + ': ' + formatYamlScalar(entry) + '\n';
			}
		}
		return out;
	}

	return indent + formatYamlScalar(value) + '\n';
}
