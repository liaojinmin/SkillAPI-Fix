/**
 * Requires one of the given values to be active for the
 * value with the given key for this input to be visible.
 * (this is to be set to each input type as a function)
 *
 * @param {string} key    - the value key of the required value input
 * @param {Array}  values - the list of values that result in this being visible
 */
function requireValue(key, values) {
	this.requirements = this.requirements || [];
	this.requirements.push({ key: key, values: values });
	return this;
}

function copyRequirements(source, target) {
    if (source.requirements) {
        target.requirements = source.requirements;
    }
    return target;
}

/**
 * Applies the values required from above
 */ 
function applyRequireValues() {
	for (var i = 0; this.requirements && i < this.requirements.length; i++)
	{
		var key = this.requirements[i].key;
		var values = this.requirements[i].values;
		
		var element = document.getElementById(key);
		if (element != null)
		{
			element.requireLists = element.requireLists || [];
			element.requireLists.push({ element: this, values: values });
			element.addEventListener('change', checkRequireValue);
			checkRequireValue.bind(element)();
		}
	}
}

/**
 * Does the check when an input is updated to determine
 * the visibility for those requiring certain values.
 *
 * @param {Object} e - event data
 */ 
function checkRequireValue(e) {
	for (var i = 0; i < this.requireLists.length; i++) {
		var requireData = this.requireLists[i];
		var visible = false;
		var current = this.value || this.selectedIndex;
		for (var j = 0; j < requireData.values.length; j++) {
			var required = requireData.values[j];
			// 字符串比较忽略大小写：布尔选项加载后可能是 'true'，而需求列表写的是 'True'
			if (required == current
				|| (typeof required === 'string' && String(current).toLowerCase() === required.toLowerCase())) {
				visible = true;
			}
		}
		if (visible) {
			requireData.element.show();
		} else {
			requireData.element.hide();
		}
	}
}

/**
 * Sets the tooltip of the input label to show a description of the value
 *
 * @param {string} text - the text to display in the tooltip
 */
function setTooltip(text) {
	if (text == null) {
		this.tooltip = 'null';
		return this;
	}
	if (typeof text !== 'string') {
		//console.log(text)
		this.tooltip = 'not string';
		return this;
	}
	if (text.charAt(0) === '[') {
		this.tooltip = text;
	} else {
		this.tooltip = '[' + this.key + '] ' + text;
	}
	return this;
}

/**
 * 数值外观的字符串转成数字，其余保持原样（供属性值导出使用）
 */
function asNumberIfNumeric(value) {
	if (typeof value === 'number') return value;
	var text = String(value);
	if (/^[-+]?([0-9]+|[0-9]*\.[0-9]+|[0-9]+\.[0-9]*)$/.test(text)) return Number(text);
	return value;
}

/**
 * 统一取输入项的 [键, 值] 对，供新 YAML 写入器（stringifyYAML）使用。
 * 大多数输入项只产生一个键值对；NoteValue（key 为 null）不产生配置；
 * AttributeValue 通过自身的 getSavePairs 产生 base / scale 两个键。
 *
 * @param {Object} input - 输入项实例
 * @returns {Array} [[key, value], ...]
 */
function inputSavePairs(input) {
	if (typeof input.getSavePairs === 'function') return input.getSavePairs();
	if (input.key === null || input.key === undefined) return [];
	return [[input.key, input.getSaveValue()]];
}

/**
 * Represents a defined list of options for a value
 * that is stored as an index instead of the names of
 * the values themselves.
 * 
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key for the value
 * @param {Array}  list  - the list of available options
 * @param {Number} index - the current selected index
 *
 * @constructor
 */ 
function IndexListValue(name, key, list, index) {
	this.name = name;
	this.key = key;
	this.list = list;
	this.index = index;
	
	this.label = undefined;
	this.select = undefined;
	this.hidden = false;
}

IndexListValue.prototype.dupe = function() {
    return new IndexListValue(this.name, this.key, this.list, this.index)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
IndexListValue.prototype.requireValue = requireValue;
IndexListValue.prototype.applyRequireValues = applyRequireValues;
IndexListValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
IndexListValue.prototype.createHTML = function(target) {
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	this.select = document.createElement('select');
	this.select.id = this.key;
	for (var i = 0; i < this.list.length; i++)
	{
		var option = document.createElement('option');
		option.innerHTML = this.list[i];
		this.select.add(option);
	}
	this.select.selectedIndex = this.index;
	target.appendChild(this.select);
}

/**
 * Hides the HTML elements of the value
 */
IndexListValue.prototype.hide = function() {
	if (this.label && this.select && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.select.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
IndexListValue.prototype.show = function() {
	if (this.label && this.select && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.select.style.display = 'block';
	}
}

/**
 * Updates the current index of the value using the HTML elements
 */ 
IndexListValue.prototype.update = function() {
	if (this.select) 
	{
		this.index = this.select.selectedIndex;
	}
}

/**
 * 导出为配置值（当前选中下标）
 */
IndexListValue.prototype.getSaveValue = function() {
	return this.index;
}

/**
 * Loads a config value
 *
 * @param {integer} value - config int value
 */
IndexListValue.prototype.load = function(value) {
	this.index = value;
}

/**
 * Represents a defined list of options for a value
 * 
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key for the value
 * @param {string[]}  list  - the list of available options
 * @param {string} value - the current selected value
 *
 * @constructor
 */ 
function ListValue(name, key, list, value) {
	this.name = name;
	this.key = key;
	this.list = list;
	this.value = value;
	
	this.label = undefined;
	this.select = undefined;
	this.hidden = false;
}

ListValue.prototype.dupe = function() {
    return new ListValue(this.name, this.key, this.list, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
ListValue.prototype.requireValue = requireValue;
ListValue.prototype.applyRequireValues = applyRequireValues;
ListValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
ListValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
	if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    } 
	target.appendChild(this.label);
	
	this.select = document.createElement('select');
	this.select.id = this.key;
	var selected = -1;
	
	var vLower = this.value.toLowerCase().replace('_', ' ');
	for (var i = 0; i < this.list.length; i++)
	{
		var option = document.createElement('option');
		option.innerHTML = this.list[i];
		this.select.add(option);
		
		var lower = this.list[i].toLowerCase().replace('_', ' ');
		if (lower === vLower || (selected == -1 && this.list[i] == 'None'))
		{
			selected = i;
		}
	}
	this.select.selectedIndex = Math.max(0, selected);
	target.appendChild(this.select);
}

/**
 * Hides the HTML elements of the value
 */
ListValue.prototype.hide = function()
{
	if (this.label && this.select && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.select.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
ListValue.prototype.show = function()
{
	if (this.label && this.select && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.select.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
ListValue.prototype.update = function()
{
	if (this.select) 
	{
		this.value = this.select[this.select.selectedIndex].innerHTML;
		if (this.value == 'None')
		{
			this.value = '';
		}
	}
}

/**
 * 导出为配置值：布尔选项（True / False，任意大小写）写成真正的布尔值，
 * 'None' 表示的空选项写成空字符串，其余保持字符串
 */
ListValue.prototype.getSaveValue = function()
{
	if (this.value === 'None') return '';
	if (typeof this.value === 'string' && YAML_BOOL_STRING_RE.test(this.value))
	{
		return this.value.toLowerCase() === 'true';
	}
	return this.value;
}

/**
 * Loads a config value
 *
 * @param {string} value - config string value
 */
ListValue.prototype.load = function(value) {
	if (typeof value === 'boolean') value = value ? 'True' : 'False';
	this.value = value;
}

/**
 * Represents a scaling double value
 *
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key of the value
 * @param {Number} base  - the current starting value
 * @param {Number} scale - the current scale of the value
 *
 * @constructor
 */
function AttributeValue(name, key, base, scale) {
	this.name = name;
	this.key = key;
	this.base = base;
	this.scale = scale;
	this.label = undefined;
	this.left = undefined;
	this.right = undefined;
	this.baseBox = undefined;
	this.scaleBox = undefined;
	this.hidden = false;
}

AttributeValue.prototype.dupe = function() {
    return new AttributeValue(this.name, this.key, this.base, this.scale)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
AttributeValue.prototype.requireValue = requireValue;
AttributeValue.prototype.applyRequireValues = applyRequireValues;
AttributeValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
AttributeValue.prototype.createHTML = function(target) {
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	this.baseBox = document.createElement('input');
	this.baseBox.id = this.key + '-base';
	this.baseBox.value = this.base;
	this.baseBox.className = 'base';
	target.appendChild(this.baseBox);
	
	this.left = document.createElement('label');
	this.left.innerHTML = '+ (';
	this.left.className = 'attrLabel';
	target.appendChild(this.left);
	
	this.scaleBox = document.createElement('input');
	this.scaleBox.id = this.key + '-scale';
	this.scaleBox.value = this.scale;
	this.scaleBox.className = 'scale';
	target.appendChild(this.scaleBox);
	
	this.right = document.createElement('label');
	this.right.innerHTML = ')';
	this.right.className = 'attrLabel';
	target.appendChild(this.right);
}

/**
 * Hides the HTML elements of the value
 */
AttributeValue.prototype.hide = function() {
	if (this.label && this.baseBox && this.scaleBox && this.left && this.right && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.baseBox.style.display = 'none';
		this.left.style.display = 'none';
		this.scaleBox.style.display = 'none';
		this.right.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
AttributeValue.prototype.show = function() {
	if (this.label && this.baseBox && this.scaleBox && this.left && this.right && this.hidden) {
		this.hidden = false;
		this.label.style.display = 'block';
		this.baseBox.style.display = 'block';
		this.left.style.display = 'block';
		this.scaleBox.style.display = 'block';
		this.right.style.display = 'block';
	}
}

/**
 * Updates the current values using the HTML elements
 */ 
AttributeValue.prototype.update = function() {
	if (this.baseBox && this.scaleBox) {
		this.base = this.baseBox.value;
		this.scale = this.scaleBox.value;
	}
}

/**
 * 属性值导出为 base / scale 两个键（mana-tick 只导出单键）
 * 数值外观的字符串转成数字写出，避免 '1' 这类带引号输出
 *
 * @returns {Array} [[key, value], ...]
 */
AttributeValue.prototype.getSavePairs = function() {
	if (this.key === 'mana-tick') {
		return [[this.key, asNumberIfNumeric(this.base)]];
	}
	return [
		[this.key + '-base', asNumberIfNumeric(this.base)],
		[this.key + '-scale', asNumberIfNumeric(this.scale)]
	];
}

AttributeValue.prototype.loadValue = function(value) {
	this.base = value;
}

/**
 * Loads a config value
 *
 * @param {float} value - config double value
 */
AttributeValue.prototype.loadBase = function(value) {
	this.base = value;
}

/**
 * Loads a config value
 *
 * @param {float} value - config double value
 */
AttributeValue.prototype.loadScale = function(value) {
	this.scale = value;
}

/**
 * Represents a fixed double value
 *
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key of the value
 * @param {Number} value - the current value
 *
 * @constructor
 */
function DoubleValue(name, key, value) {
	this.name = name;
	this.key = key;
	this.value = value;
	
	this.label = undefined;
	this.box = undefined;
	this.hidden = false;
}

DoubleValue.prototype.dupe = function() {
    return new DoubleValue(this.name, this.key, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
DoubleValue.prototype.requireValue = requireValue;
DoubleValue.prototype.applyRequireValues = applyRequireValues;
DoubleValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
DoubleValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	this.box = document.createElement('input');
	this.box.id = this.key;
	this.box.value = this.value;
	this.box.addEventListener('input', filterDouble);
	target.appendChild(this.box);
}

/**
 * Hides the HTML elements of the value
 */
DoubleValue.prototype.hide = function()
{
	if (this.label && this.box && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.box.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
DoubleValue.prototype.show = function()
{
	if (this.label && this.box && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.box.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
DoubleValue.prototype.update = function()
{
	if (this.box) 
	{
		this.value = Number(this.box.value);
	}
}

/**
 * 导出为配置值（数字）
 */
DoubleValue.prototype.getSaveValue = function() {
	return this.value;
}

/**
 * Loads a config value
 *
 * @param {float} value - config double value
 */
DoubleValue.prototype.load = function(value)
{
	this.value = value;
}

/**
 * Represents a fixed integer value
 *
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key of the value
 * @param {Number} value - the current value
 *
 * @constructor
 */
function IntValue(name, key, value)
{
	this.name = name;
	this.key = key;
	this.value = value;
	
	this.label = undefined;
	this.box = undefined;
	this.hidden = false;
}

IntValue.prototype.dupe = function()
{
    return new IntValue(this.name, this.key, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
IntValue.prototype.requireValue = requireValue;
IntValue.prototype.applyRequireValues = applyRequireValues;
IntValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
IntValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	this.box = document.createElement('input');
	this.box.id = this.key;
	this.box.value = this.value;
	this.box.addEventListener('input', filterInt);
	target.appendChild(this.box);
}

/**
 * Hides the HTML elements of the value
 */
IntValue.prototype.hide = function()
{
	if (this.label && this.box && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.box.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
IntValue.prototype.show = function()
{
	if (this.label && this.box && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.box.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
IntValue.prototype.update = function() {
	if (this.box) 
	{
		this.value = Number(this.box.value);
	}
}

/**
 * 导出为配置值（数字）
 */
IntValue.prototype.getSaveValue = function()
{
	return this.value;
}

/**
 * Loads a config value
 *
 * @param {integer} value - config int value
 */
IntValue.prototype.load = function(value) {
	this.value = value;
}

/**
 * Represents a fixed string value
 *
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key of the value
 * @param {string} value - the current value
 *
 * @constructor
 */
function StringValue(name, key, value) {
	this.name = name;
	this.key = key;
	this.value = value;
	
	this.label = undefined;
	this.box = undefined;
	this.hidden = false;
}

StringValue.prototype.dupe = function()
{
    return new StringValue(this.name, this.key, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the functions at the top, see comments there -- //
StringValue.prototype.requireValue = requireValue;
StringValue.prototype.applyRequireValues = applyRequireValues;
StringValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
StringValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	this.box = document.createElement('input');
	this.box.id = this.key;
	this.box.value = this.value;
	target.appendChild(this.box);
}

/**
 * Hides the HTML elements of the value
 */
StringValue.prototype.hide = function()
{
	if (this.label && this.box && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.box.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
StringValue.prototype.show = function()
{
	if (this.label && this.box && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.box.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
StringValue.prototype.update = function()
{
	if (this.box) 
	{
		this.value = this.box.value;
	}
}

/**
 * 导出为配置值（字符串，由写入器决定是否需要引号）
 */
StringValue.prototype.getSaveValue = function()
{
	return (this.value === null || this.value === undefined) ? '' : String(this.value);
}

/**
 * Loads a config value
 *
 * @param {string} value - config string value
 */
StringValue.prototype.load = function(value)
{
	if (value === null || value === undefined) this.value = '';
	else if (typeof value === 'object') this.value = '';
	else this.value = String(value);
}

/**
 * 表单内的纯说明块：只渲染 HTML 说明，不读写任何配置项。
 * 用于在属性面板里给出写法参考（公式、枚举含义等）。
 *
 * @param {string} html - 说明内容，允许 HTML
 * @constructor
 */
function NoteValue(html) {
	this.html = html;
	this.key = null;
	this.hidden = false;
}

NoteValue.prototype.dupe = function() {
	return new NoteValue(this.html);
}

NoteValue.prototype.requireValue = function() {
	return this;
}

NoteValue.prototype.applyRequireValues = function() { }

NoteValue.prototype.createHTML = function(target) {
	var note = document.createElement('div');
	note.className = 'formNote';
	note.innerHTML = this.html;
	target.appendChild(note);
}

NoteValue.prototype.update = function() { }

/**
 * Represents a fixed string value
 *
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key of the value
 * @param {Array}  value - the current value
 *
 * @constructor
 */
function StringListValue(name, key, value)
{
	this.name = name;
	this.key = key;
	this.value = value;
	
	this.label = undefined;
	this.box = undefined;
	this.hidden = false;
}

StringListValue.prototype.dupe = function()
{
    return new StringListValue(this.name, this.key, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
StringListValue.prototype.requireValue = requireValue;
StringListValue.prototype.applyRequireValues = applyRequireValues;
StringListValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
StringListValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
	this.label.className = 'areaLabel';
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
	var content = '';
	for (var i = 0; i < this.value.length; i++)
	{
		content += this.value[i];
		if (i != this.value.length - 1) content += '\n';
	}
	
	this.box = document.createElement('textarea');
	this.box.id = this.key;
	this.box.value = content;
	target.appendChild(this.box);
}

/**
 * Hides the HTML elements of the value
 */
StringListValue.prototype.hide = function()
{
	if (this.label && this.box && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.box.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
StringListValue.prototype.show = function()
{
	if (this.label && this.box && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.box.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
StringListValue.prototype.update = function()
{
	if (this.box) 
	{
		this.value = this.box.value.split('\n');
	}
}

/**
 * 导出为配置值（字符串数组，由写入器决定每项是否需要引号）
 */
StringListValue.prototype.getSaveValue = function()
{
	return this.value;
}

/**
 * Loads a config value
 *
 * @param {Array} value - config string list value
 */ 
StringListValue.prototype.load = function(value)
{	
	this.value = value;
}

/**
 * Represents a defined list of options for a value
 * 
 * @param {string} name  - the display name of the value
 * @param {string} key   - the config key for the value
 * @param {Array}  list  - the list of available options
 * @param {Array} values - the default values to include
 *
 * @constructor
 */ 
function MultiListValue(name, key, list, values) 
{
	this.name = name;
	this.key = key;
	this.list = list;
	this.values = values || [];
	
	this.label = undefined;
	this.select = undefined;
    this.valueContainer = undefined;
	this.div = undefined;
    this.hidden = false;
}

MultiListValue.prototype.dupe = function()
{
    return new MultiListValue(this.name, this.key, this.list, this.values)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
MultiListValue.prototype.requireValue = requireValue;
MultiListValue.prototype.applyRequireValues = applyRequireValues;
MultiListValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
MultiListValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
	if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    } 
	target.appendChild(this.label);
	
	this.select = document.createElement('select');
	this.select.id = this.key;
	var selected = -1;
	
    var option = document.createElement('option');
    option.innerHTML = '- Select -';
    this.select.add(option);
	for (var i = 0; i < this.list.length; i++)
	{
		option = document.createElement('option');
		option.innerHTML = this.list[i];
		this.select.add(option);
	}
	this.select.selectedIndex = 0;
    this.select.inputRef = this;
    this.select.addEventListener('change', function(e) {
        if (this.selectedIndex != 0)
        {
            var val = this[this.selectedIndex].innerHTML;
            //this.inputRef.values.add(val);
            this.inputRef.populate(val);
            this.selectedIndex = 0;
        }
    });
	target.appendChild(this.select);
    
    this.help = document.createElement('label');
    this.help.innerHTML = '- Click to remove -';
    this.help.className = 'grayed';
    target.appendChild(this.help);
    
    this.div = document.createElement('div');
    this.div.className = 'byteList';
    target.appendChild(this.div);
    
    for (var i = 0; i < this.values.length; i++) {
        this.populate(this.values[i]);
    }
}

MultiListValue.prototype.populate = function(value)
{
    var entry = document.createElement('div');
    entry.className = 'multilist';
    entry.innerHTML = value;
    entry.addEventListener('click', function(e) { 
        this.parentNode.removeChild(this);
    });
    this.div.appendChild(entry);
};

/**
 * Hides the HTML elements of the value
 */
MultiListValue.prototype.hide = function()
{
	if (this.label && this.select && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.select.style.display = 'none';
        this.div.style.display = 'none';
	}
};

/**
 * Shows the HTML elements of the value
 */
MultiListValue.prototype.show = function()
{
	if (this.label && this.select && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.select.style.display = 'block';
        this.div.style.display = 'block';
	}
};

/**
 * Updates the current value using the HTML elements
 */ 
MultiListValue.prototype.update = function()
{
    this.values = [];
    for (var entry = this.div.firstChild; entry !== null; entry = entry.nextSibling) {
        this.values.push(entry.innerHTML);
    }
}

/**
 * 导出为配置值（已选字符串数组，由写入器决定每项是否需要引号）
 */
MultiListValue.prototype.getSaveValue = function()
{
	return this.values;
}

/**
 * Loads a config value
 *
 * @param {Array} value - config array value
 */
MultiListValue.prototype.load = function(value)
{
	this.values = value;
}

/**
 * Represents a byte-represented list of options
 *
 * @param {string} name   - the display name of the value
 * @param {string} key    - the config key of the value
 * @param {Array}  values - the list of names for the values
 * @param {number} value  - the current value
 *
 * @constructor
 */
function ByteListValue(name, key, values, value)
{
	this.name = name;
	this.key = key;
	this.value = value;
	this.values = values;
    
	this.label = undefined;
	this.div = undefined;
	this.hidden = false;
}

ByteListValue.prototype.dupe = function()
{
    return new ByteListValue(this.name, this.key, this.values, this.value)
        .setTooltip(this.tooltip);
}

// -- Hooking up the function at the top, see comments there -- //
ByteListValue.prototype.requireValue = requireValue;
ByteListValue.prototype.applyRequireValues = applyRequireValues;
ByteListValue.prototype.setTooltip = setTooltip;

/**
 * Creates the form HTML for the value and appends
 * it to the target element
 *
 * @param {Element} target - the HTML element to append to
 */ 
ByteListValue.prototype.createHTML = function(target) 
{
	this.label = document.createElement('label');
	this.label.innerHTML = this.name;
	this.label.className = 'areaLabel';
    if (this.tooltip) {
        this.label.setAttribute('data-tooltip', this.tooltip);
        this.label.className = 'tooltip';
    }
	target.appendChild(this.label);
	
    // Add div elements
    this.checkboxes = [];
    this.div = document.createElement('div');
    this.div.className = 'byteList';
    var html = '';
    for (var i = 0; i < this.values.length; i++)
    {
        var id = this.key + '-' + this.values[i].replace(' ', '-').toLowerCase();
        var checked = (this.value & (1 << i)) ? ' checked' : '';
        html += '<input type="checkbox" name="byte' + i + '" id="' + id + '"' + checked + '>' + this.values[i] + '<br>';
    }
    this.div.innerHTML = html;
    for (var i = 0; i < this.div.childNodes.length; i += 3) 
    {
        this.checkboxes[i / 3] = this.div.childNodes[i];
    }
    target.appendChild(this.div);
}

/**
 * Hides the HTML elements of the value
 */
ByteListValue.prototype.hide = function()
{
	if (this.label && this.div && !this.hidden)
	{
		this.hidden = true;
		this.label.style.display = 'none';
		this.div.style.display = 'none';
	}
}

/**
 * Shows the HTML elements of the value
 */
ByteListValue.prototype.show = function()
{
	if (this.label && this.div && this.hidden)
	{
		this.hidden = false;
		this.label.style.display = 'block';
		this.div.style.display = 'block';
	}
}

/**
 * Updates the current value using the HTML elements
 */ 
ByteListValue.prototype.update = function()
{
	if (this.div) 
	{
        this.value = 0;
        for (var i = 0; i < this.checkboxes.length; i++)
        {
            if (this.checkboxes[i].checked) 
            {
                this.value += (1 << i);
            }
        }
	}
}

/**
 * 导出为配置值（位掩码数字）
 */
ByteListValue.prototype.getSaveValue = function()
{
	return this.value;
}

/**
 * Loads a config value
 *
 * @param {Array} value - config string list value
 */ 
ByteListValue.prototype.load = function(value)
{	
	this.value = value;
}
