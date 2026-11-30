/**
 * The MIT License (MIT)
 *
 * Copyright (c) 2015 Steven Sucy
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
 
var ATTRIBS = [
    'vitality',
    'spirit',
    'intelligence',
    'dexterity',
    'strength'
];

depend('sounds');
depend('filter');
depend('input');
depend('yaml');
depend('component', function() {

	// Set up component option lists
	setupOptionList(document.getElementById('triggerOptions'), Trigger, Type.TRIGGER);
	setupOptionList(document.getElementById('targetOptions'), Target, Type.TARGET);
	setupOptionList(document.getElementById('conditionOptions'), Condition, Type.CONDITION);
	setupOptionList(document.getElementById('mechanicOptions'), Mechanic, Type.MECHANIC);

	// 选择器搜索
	bindOptionSearch('triggerSearch', ['triggerOptions']);
	bindOptionSearch('componentSearch', ['targetOptions', 'conditionOptions', 'mechanicOptions']);
});
depend('material', function() {
	depend('skill', function() {
		document.getElementById('skillList').addEventListener('change', function(e) {
			activeSkill.update();
			if (activeComponent)
			{
				activeComponent.update();
			}
			if (this.selectedIndex == this.length - 1)
			{
				newSkill();
			}
			else 
			{
				activeSkill = skills[this.selectedIndex];
				activeSkill.apply();
				showSkillPage('builder');
			}
		});
		document.getElementById('skillDetails').addEventListener('click', function(e) {
			activeSkill.createFormHTML();
			showSkillPage('skillForm');
		});
		document.getElementById('saveButton').addEventListener('click', function(e) {
			saveToFile('skills.yml', getSkillSaveData());
			toast('已下载 skills.yml');
		});
		document.getElementById('saveSkill').addEventListener('click', function(e) {
			saveToFile(activeSkill.data[0].value + '.yml', activeSkill.getSaveString());
			toast('已下载 ' + activeSkill.data[0].value + '.yml');
		});
		document.getElementById('deleteSkill').addEventListener('click', function(e) {
			var list = document.getElementById('skillList');
			var index = list.selectedIndex;
			var name = skills[index] ? skills[index].data[0].value : '';

			showConfirm('确定删除技能「' + name + '」吗？此操作不可撤销。', function() {
				skills.splice(index, 1);
				if (skills.length == 0)
				{
					newSkill();
				}
				list.remove(index);
				index = Math.min(index, skills.length - 1);
				activeSkill = skills[index];
				list.selectedIndex = index;

				activeSkill.apply();
				showSkillPage('builder');
				toast('已删除技能：' + name, 'warn');
			});
		});
	});
	
	depend('class', function() {
		document.getElementById('classList').addEventListener('change', function(e) {
			activeClass.update();
			if (this.selectedIndex == this.length - 1)
			{
				newClass();
			}
			else 
			{
				activeClass = classes[this.selectedIndex];
				activeClass.createFormHTML();
			}
		});
		document.getElementById('saveButton').addEventListener('click', function(e) {
			saveToFile('classes.yml', getClassSaveData());
			toast('已下载 classes.yml');
		});
	});
});

/* --------------------------------------------------------------------------
   主题切换（深色 / 浅色）
   -------------------------------------------------------------------------- */

var THEME_KEY = 'theme';

function applyTheme(theme) {
	document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
	var next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
	applyTheme(next);
	localStorage.setItem(THEME_KEY, next);
}

function initTheme() {
	// 初始主题已由 <head> 内联脚本设置（防闪烁），这里只需绑定切换按钮
	var button = document.getElementById('themeToggle');
	if (button) button.addEventListener('click', toggleTheme);
}

/* --------------------------------------------------------------------------
   左侧列表栏收起 / 展开
   -------------------------------------------------------------------------- */

var LIST_PANE_COLLAPSED_KEY = 'listPaneCollapsed';

function applyListPaneState(collapsed) {
	var skillsPane = document.getElementById('skills');
	var classesPane = document.getElementById('classes');
	if (skillsPane) skillsPane.classList.toggle('listCollapsed', collapsed);
	if (classesPane) classesPane.classList.toggle('listCollapsed', collapsed);
}

function toggleListPane() {
	var collapsed = !document.getElementById('skills').classList.contains('listCollapsed');
	applyListPaneState(collapsed);
	localStorage.setItem(LIST_PANE_COLLAPSED_KEY, collapsed ? 'true' : 'false');

	// 列表宽度变化会改变源码预览的可用空间，需重新分栏 / 悬浮
	if (typeof updateYamlPreviewLayout === 'function') {
		updateYamlPreviewLayout();
	}
}

function initListPaneToggle() {
	applyListPaneState(localStorage.getItem(LIST_PANE_COLLAPSED_KEY) === 'true');
	var buttons = document.querySelectorAll('.listToggle');
	for (var i = 0; i < buttons.length; i++) {
		buttons[i].addEventListener('click', toggleListPane);
	}
}

/* --------------------------------------------------------------------------
   属性面板自动保存
   -------------------------------------------------------------------------- */

/* 当前显示在右侧属性面板中的表单所属对象（组件 / 技能 / 职业） */
var formOwner = null;

/**
 * 提交属性面板中尚未点「确认」的修改
 * 切换组件、切换技能、保存或关闭面板前调用，避免参数丢失
 *
 * @returns {boolean} 是否提交了内容
 */
function commitFormEdit() {
	var owner = formOwner;
	if (!owner || !owner.form || !owner.form.parentNode || typeof owner.update !== 'function') {
		return false;
	}
	owner.update();
	return true;
}

/**
 * 丢弃当前表单引用
 * 从文件导入数据前调用，避免旧界面的值覆盖新导入的数据
 */
function discardFormEdit() {
	formOwner = null;
}

function getSkillSaveData() {
    commitFormEdit();
    activeSkill.update();
    if (activeComponent) {
        activeComponent.update();
    }
    var data = 'loaded: false\n';
    var alphabetic = skills.slice(0);
    alphabetic.sort(function(a, b) {
        var an = a.data[0].value;
        var bn = b.data[0].value;
        if (an > bn) return 1;
        if (an < bn) return -1;
        return 0;
    });
    for (var i = 0; i < alphabetic.length; i++) {
        data += alphabetic[i].getSaveString();
    }
    return data;
}

function getClassSaveData() {
    activeClass.update();
    var data = 'loaded: false\n';
    for (var i = 0; i < classes.length; i++)
    {
        data += classes[i].getSaveString();
    }
    return data;
}

function setupOptionList(div, list, type) 
{
	var x;
    var i = 0;
    var output = '';
	for (x in list)
	{
        if (i % 4 == 0)
            output += '| ';
        output += '[[' + list[x].name + '|_' + type.substr(0, 1).toUpperCase() + type.substr(1) + ' ' + list[x].name + ']] | ';
        i++;
        if (i % 4 == 0)
            output += '\n';
     
		var e = document.createElement('h5');
        if (list[x].premium)
            e.className = 'premium';
		e.innerHTML = list[x].name;
		e.component = list[x];
		e.tabIndex = 0;
		e.addEventListener('mouseenter', function(e) {
			showOptionTip(this, this.component.name, getOptionDescription(this.component));
		});
		e.addEventListener('mouseleave', hideOptionTip);
		e.addEventListener('focus', function(e) {
			showOptionTip(this, this.component.name, getOptionDescription(this.component));
		});
		e.addEventListener('blur', hideOptionTip);
		e.addEventListener('keydown', function(e) {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				this.click();
			}
		});
		e.addEventListener('click', function(e) {
			if (activeComponent == activeSkill && activeSkill.usingTrigger(this.component.name)) {
				showSkillPage('builder');
			} else {
				showSkillPage('skillForm');
				var component = new this.component.construct();
				component.parent = activeComponent;
				activeComponent.components.push(component);
				component.createBuilderHTML(activeComponent.html);
				component.createFormHTML();
			}
		});
		div.appendChild(e);
	}
    
    //saveToFile('wiki_' + type + '.txt', output);
}

/**
 * 组件选择列表，供搜索框统一重置
 */
var OPTION_LISTS = [ 'triggerOptions', 'targetOptions', 'conditionOptions', 'mechanicOptions' ];
var OPTION_SEARCH_INPUTS = [];

/**
 * 给选择器绑定搜索框
 *
 * @param {string} inputId  - 搜索框 id
 * @param {Array}  listIds  - 需要过滤的列表 id
 */
function bindOptionSearch(inputId, listIds) {
	var input = document.getElementById(inputId);
	if (!input) return;
	OPTION_SEARCH_INPUTS.push(input);
	input.addEventListener('input', function(e) {
		var query = this.value.trim().toLowerCase();
		for (var i = 0; i < listIds.length; i++) {
			filterOptionList(listIds[i], query);
		}
	});
}

/**
 * 按关键字过滤单个列表中的 h5 选项
 */
function filterOptionList(listId, query) {
	var list = document.getElementById(listId);
	if (!list) return;
	var items = list.getElementsByTagName('h5');
	for (var i = 0; i < items.length; i++) {
		var match = query === '' || items[i].textContent.toLowerCase().indexOf(query) >= 0;
		items[i].style.display = match ? '' : 'none';
	}
}

/**
 * 清空搜索并恢复全部选项
 */
function resetOptionSearch() {
	for (var i = 0; i < OPTION_SEARCH_INPUTS.length; i++) {
		OPTION_SEARCH_INPUTS[i].value = '';
	}
	for (var j = 0; j < OPTION_LISTS.length; j++) {
		filterOptionList(OPTION_LISTS[j], '');
	}
}

/**
 * 右侧属性面板拖拽调宽
 *
 * 宽度会保存在 localStorage.formWidth，下次打开自动恢复；
 * 同时保证组件树至少保留 Math.min(560, 视口宽 - 620) 的空间。
 */
var FORM_MIN_WIDTH = 300;

function clampFormWidth(width) {
	var max = Math.max(FORM_MIN_WIDTH, Math.min(window.innerWidth * 0.6, window.innerWidth - 620));
	return Math.round(Math.max(FORM_MIN_WIDTH, Math.min(width, max)));
}

function initFormResizer() {
	var resizer = document.getElementById('formResizer');
	var form = document.getElementById('skillForm');
	if (!resizer || !form) return;

	var saved = parseInt(localStorage.getItem('formWidth'), 10);
	if (saved > 0 && window.innerWidth > 1080) {
		form.style.width = clampFormWidth(saved) + 'px';
	}

	// 与属性面板的可见状态保持一致（面板隐藏时不显示拖拽条）
	if (window.getComputedStyle(form).display !== 'none') {
		resizer.style.display = 'block';
	}

	var dragging = false;
	var rightEdge = 0;

	resizer.addEventListener('mousedown', function(e) {
		if (e.button !== 0) return;
		e.preventDefault();
		dragging = true;
		rightEdge = form.getBoundingClientRect().right;
		resizer.className = 'formResizer active';
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
	});

	window.addEventListener('mousemove', function(e) {
		if (!dragging) return;
		form.style.width = clampFormWidth(rightEdge - e.clientX) + 'px';
	});

	window.addEventListener('mouseup', endFormDrag);
	window.addEventListener('blur', endFormDrag);

	window.addEventListener('resize', function() {
		var current = parseInt(form.style.width, 10);
		if (current > 0) {
			form.style.width = clampFormWidth(current) + 'px';
		}
	});

	function endFormDrag() {
		if (!dragging) return;
		dragging = false;
		resizer.className = 'formResizer';
		document.body.style.cursor = '';
		document.body.style.userSelect = '';
		var width = parseInt(form.style.width, 10);
		if (width > 0) {
			localStorage.setItem('formWidth', width);
		}
		updateYamlPreviewLayout();
	}
}

/* --------------------------------------------------------------------------
   组件树统一宽度同步
   --------------------------------------------------------------------------
   卡片默认限宽 680px；当某个组件名称过长时，按最长卡片所需宽度
   通过 --tree-w 变量把全部卡片一起拉宽（其它组件同步变宽），
   超过容器可用宽度时按 100% 收拢，超长名称仍由省略号收尾。
   -------------------------------------------------------------------------- */

var TREE_BASE_WIDTH = 680;
/* 每深一层，卡片可用宽度因缩进（margin 20 + padding 13 + 边线 1）损失约 34px，
   宽度计算需要按深度补偿，否则深层长名称会把按钮挤到换行 */
var TREE_INDENT_PER_DEPTH = 34;

var treeWidthProbe = null;

/**
 * 用离屏探针实测标签文本的自然渲染宽度。
 * 不能用 h3.scrollWidth——未溢出时它跟随卡片布局宽度，会经 CSS min(…,100%)
 * 与容器宽度/滚动条形成"测量→写回→布局→再测量"的回流反馈，导致界面持续振荡。
 * 探针与 .component h3 字体严格一致，并等价其 min-width: 100px。
 */
function measureLabelText(text) {
	if (!treeWidthProbe) {
		treeWidthProbe = document.createElement('div');
		treeWidthProbe.className = 'treeWidthProbe';
		treeWidthProbe.setAttribute('aria-hidden', 'true');
		document.body.appendChild(treeWidthProbe);
	}
	treeWidthProbe.textContent = '';
	var probeText = document.createElement('span');
	probeText.className = 'probeText';
	// h3 内的类型胶囊是 ::before 生成内容：textContent 取不到但占布局宽度，
	// 用等宽占位计入（取最宽的"触发器"胶囊）
	var capsule = document.createElement('i');
	capsule.className = 'probeCapsule';
	capsule.textContent = '触发器';
	probeText.appendChild(capsule);
	probeText.appendChild(document.createTextNode(text));
	treeWidthProbe.appendChild(probeText);
	return Math.max(probeText.offsetWidth, 100);
}

function syncTreeWidth() {
	var content = document.getElementById('builderContent');
	if (!content) return;

	var cards = content.getElementsByClassName('component');
	var needed = TREE_BASE_WIDTH;

	for (var i = 0; i < cards.length; i++) {
		var card = cards[i];
		var label = card.getElementsByTagName('h3')[0];
		if (!label) continue;

		// 标签所需宽度：离屏探针实测文本自然宽度（与卡片布局无关）
		var labelWidth = measureLabelText(label.textContent);

		// 按钮区实测宽度（grip / 添加 / 显隐 / 上移下移 / 复制 / 删除）
		var chrome = 0;
		var buttons = 0;
		for (var node = card.firstElementChild; node; node = node.nextElementSibling) {
			if (node === label) continue;
			chrome += node.offsetWidth;
			buttons++;
		}

		// 卡片所在层级深度（每多一层损失一次缩进宽度）
		var depth = 0;
		var ancestor = card.parentNode;
		while (ancestor && ancestor !== content) {
			if (typeof ancestor.className === 'string'
				&& ancestor.className.indexOf('componentChildren') >= 0) {
				depth++;
			}
			ancestor = ancestor.parentNode;
		}

		// 间距（gap 6px）+ 卡片左右内边距（14 + 10）+ 深度缩进补偿
		var total = labelWidth + chrome + 6 * Math.max(0, buttons) + 24 + TREE_INDENT_PER_DEPTH * depth;
		if (total > needed) needed = total;
	}

	// 注意：这里不能用 content.clientWidth 做上限再写回 --tree-w——
	// 卡片宽度变化会引起树高度变化，导致纵向滚动条出现/消失、clientWidth 来回翻转，
	// 两种状态各自自洽从而形成持续振荡（编辑栏关闭时构建区变宽，最容易踩中）。
	// 封顶交给 CSS 的 min(var(--tree-w), 100%)，它只影响视觉布局，不构成回流反馈。

	// 变化不足 1px 不写回，避免多余的布局失效
	var next = Math.ceil(needed);
	var current = parseFloat(content.style.getPropertyValue('--tree-w'));
	if (isNaN(current) || Math.abs(current - next) > 1) {
		content.style.setProperty('--tree-w', next + 'px');
	}
}

/**
 * 虚线插入槽只在整棵树的最底部显示一个：
 * 避免每个容器底部都有占位条把尾部组件顶到界面底端；
 * 树底部的容器被隐藏时，回退到文档顺序中最后一个可见的槽
 */
function syncAddSlotVisibility() {
	var content = document.getElementById('builderContent');
	if (!content) return;
	var slots = content.getElementsByClassName('addSlot');

	var lastVisible = -1;
	for (var i = 0; i < slots.length; i++) {
		if (slots[i].offsetParent !== null) lastVisible = i;
	}
	for (var j = 0; j < slots.length; j++) {
		slots[j].style.display = (j === lastVisible) ? '' : 'none';
	}
}

var treeWidthScheduled = false;

function scheduleTreeWidthSync() {
	if (treeWidthScheduled) return;
	treeWidthScheduled = true;
	requestAnimationFrame(function() {
		treeWidthScheduled = false;
		syncTreeWidth();
		syncAddSlotVisibility();
	});
}

function initTreeWidthSync() {
	var content = document.getElementById('builderContent');
	if (!content || typeof MutationObserver === 'undefined') return;

	var observer = new MutationObserver(scheduleTreeWidthSync);
	// attributes: 组件显隐（eye 切换）不改动子节点列表，但会影响槽的可见性回退
	observer.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });

	window.addEventListener('resize', scheduleTreeWidthSync);
	scheduleTreeWidthSync();
}

/* --------------------------------------------------------------------------
   组件介绍浮层
   -------------------------------------------------------------------------- */

var optionTipElement = null;

function ensureOptionTip() {
	if (!optionTipElement) {
		optionTipElement = document.createElement('div');
		optionTipElement.className = 'optionTip';
		document.body.appendChild(optionTipElement);
	}
	return optionTipElement;
}

/**
 * 取组件介绍：构造一次实例后缓存到定义对象上，避免每次悬停都重复构造
 */
function getOptionDescription(def) {
	if (!def) return '';
	if (typeof def.__description === 'string') return def.__description;

	var description = '';
	try {
		var instance = new def.construct();
		description = instance.description || '';
	} catch (err) {
		description = '';
	}
	def.__description = description;
	return description;
}

/**
 * 在选项下方显示介绍，空间不足时自动翻到上方并做视口内收
 */
function showOptionTip(element, name, description) {
	var tip = ensureOptionTip();

	if (!description) {
		tip.classList.remove('show');
		return;
	}

	tip.innerHTML = '';

	var title = document.createElement('div');
	title.className = 'optionTipTitle';
	title.textContent = name;
	var body = document.createElement('div');
	body.className = 'optionTipBody';
	body.textContent = description;
	tip.appendChild(title);
	tip.appendChild(body);

	tip.style.left = '0px';
	tip.style.top = '0px';
	tip.classList.add('show');

	var rect = element.getBoundingClientRect();
	var size = tip.getBoundingClientRect();

	var left = rect.left;
	if (left + size.width > window.innerWidth - 10) {
		left = window.innerWidth - size.width - 10;
	}
	if (left < 10) left = 10;

	var top = rect.bottom + 8;
	if (top + size.height > window.innerHeight - 10) {
		top = rect.top - size.height - 8;
	}
	if (top < 10) top = 10;

	tip.style.left = left + 'px';
	tip.style.top = top + 'px';
}

function hideOptionTip() {
	if (optionTipElement) {
		optionTipElement.classList.remove('show');
	}
}

// 选择器滚动时立即隐藏，避免浮层与选项错位
document.addEventListener('scroll', hideOptionTip, true);

/* --------------------------------------------------------------------------
   轻提示 / 确认弹层
   -------------------------------------------------------------------------- */

var lastToast = { message: '', time: 0 };

function toast(message, type) {
	var host = document.getElementById('toastHost');
	if (!host) return;

	// 同一时间重复触发时合并，避免弹出一串相同提示
	var now = Date.now();
	if (message === lastToast.message && now - lastToast.time < 300) return;
	lastToast = { message: message, time: now };

	var item = document.createElement('div');
	item.className = 'toast ' + (type || 'ok');
	item.textContent = message;
	host.appendChild(item);

	setTimeout(function() {
		item.className += ' out';
	}, 3200);
	setTimeout(function() {
		if (item.parentNode) item.parentNode.removeChild(item);
	}, 4000);
}

var confirmCallback = null;

function showConfirm(message, onConfirm) {
	var dialog = document.getElementById('confirmDialog');
	if (!dialog) {
		if (onConfirm) onConfirm();
		return;
	}
	document.getElementById('confirmMessage').textContent = message;
	confirmCallback = onConfirm;
	dialog.style.display = 'flex';
}

function hideConfirm() {
	var dialog = document.getElementById('confirmDialog');
	if (dialog) dialog.style.display = 'none';
	confirmCallback = null;
}

function isConfirmOpen() {
	var dialog = document.getElementById('confirmDialog');
	return !!dialog && dialog.style.display === 'flex';
}

/* --------------------------------------------------------------------------
   组件树搜索
   -------------------------------------------------------------------------- */

function filterTree(query) {
	var content = document.getElementById('builderContent');
	if (!content) return;

	var q = (query || '').trim().toLowerCase();
	var components = content.getElementsByClassName('component');
	var i;

	for (i = 0; i < components.length; i++) {
		components[i].parentNode.style.display = '';
	}
	if (q === '') return;

	for (i = 0; i < components.length; i++) {
		components[i].parentNode.style.display = 'none';
	}

	for (i = 0; i < components.length; i++) {
		var label = components[i].getElementsByTagName('h3')[0];
		if (!label || label.textContent.toLowerCase().indexOf(q) < 0) continue;

		// 命中项及其所有祖先容器保持可见
		var node = components[i].parentNode;
		while (node && node !== content) {
			if (!node.className || node.className.indexOf('componentChildren') < 0) {
				node.style.display = '';
			}
			node = node.parentNode;
		}
	}
}

function bindTreeSearch() {
	var input = document.getElementById('treeSearch');
	if (!input) return;

	input.addEventListener('input', function() {
		filterTree(this.value);
	});
	input.addEventListener('keydown', function(e) {
		if (e.key === 'Escape') {
			this.value = '';
			filterTree('');
			this.blur();
		}
	});
}

/* --------------------------------------------------------------------------
   YAML 源码预览
   --------------------------------------------------------------------------
   打开后优先作为当前标签页右侧的一列常驻显示（与属性面板共存）；
   当剩余空间不足以放下列时，自动切换为悬浮面板。
   两种模式都只能手动关闭，不会因为切换技能 / 表单而变化。
   -------------------------------------------------------------------------- */

var yamlPreviewOpen = false;
var yamlPreviewText = '';           // 高亮前的原始源码，复制时使用
var yamlPreviewWidth = 0;           // 用户拖拽设定的宽度（0 表示按可用空间自动取值）

var YAML_MIN_EDIT_WIDTH = 420;      // 分栏时主编辑区至少保留的宽度
var YAML_MIN_PREVIEW_WIDTH = 300;   // 预览面板的最小宽度
var YAML_MAX_PREVIEW_WIDTH = 620;   // 未手动拖拽时的默认最大宽度
var YAML_RESIZER_WIDTH = 6;         // 拖拽条宽度，与 CSS 保持一致

/**
 * 绑定工具栏按钮与预览面板上的按钮
 */
function initYamlPreview() {
	var button = document.getElementById('yamlButton');
	if (!button) return;

	button.addEventListener('click', function() {
		if (yamlPreviewOpen) {
			closeYamlPreview();
		} else {
			openYamlPreview();
		}
	});

	var close = document.getElementById('yamlClose');
	if (close) close.addEventListener('click', closeYamlPreview);

	var refresh = document.getElementById('yamlRefresh');
	if (refresh) refresh.addEventListener('click', function() {
		refreshYamlPreview();
		toast('已刷新 YAML 源码');
	});

	var copy = document.getElementById('yamlCopy');
	if (copy) copy.addEventListener('click', copyYamlPreview);

	var saved = parseInt(localStorage.getItem('yamlWidth'), 10);
	if (saved > 0) yamlPreviewWidth = saved;

	initYamlResizer();
	window.addEventListener('resize', updateYamlPreviewLayout);
}

/**
 * 确保拖拽条存在（放在预览面板之前，作为独立网格列）
 */
function createYamlResizer() {
	var resizer = document.getElementById('yamlResizer');
	if (resizer) return resizer;

	resizer = document.createElement('div');
	resizer.id = 'yamlResizer';
	resizer.className = 'yamlResizer';
	resizer.title = '拖动调整源码预览宽度';
	resizer.style.display = 'none';

	var panel = document.getElementById('yamlPreview');
	if (panel && panel.parentNode) panel.parentNode.insertBefore(resizer, panel);
	else document.body.appendChild(resizer);
	return resizer;
}

/**
 * 绑定预览面板左侧拖拽条（只在分栏模式下可用）
 */
function initYamlResizer() {
	var resizer = createYamlResizer();
	var panel = document.getElementById('yamlPreview');
	if (!panel) return;

	var dragging = false;
	var startX = 0;
	var startWidth = 0;

	resizer.addEventListener('mousedown', function(e) {
		if (e.button !== 0) return;
		if (!yamlPreviewOpen || panel.classList.contains('floating')) return;
		e.preventDefault();
		dragging = true;
		startX = e.clientX;
		startWidth = panel.getBoundingClientRect().width;
		resizer.className = 'yamlResizer active';
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
	});

	window.addEventListener('mousemove', function(e) {
		if (!dragging) return;
		// 面板在右侧：鼠标左移即变宽
		yamlPreviewWidth = Math.round(startWidth + (startX - e.clientX));
		updateYamlPreviewLayout();
	});

	window.addEventListener('mouseup', endYamlDrag);
	window.addEventListener('blur', endYamlDrag);

	function endYamlDrag() {
		if (!dragging) return;
		dragging = false;
		resizer.className = 'yamlResizer';
		document.body.style.cursor = '';
		document.body.style.userSelect = '';
		var width = Math.round(panel.getBoundingClientRect().width);
		if (width > 0) {
			yamlPreviewWidth = width;
			localStorage.setItem('yamlWidth', width);
		}
	}
}

/**
 * 把当前表单里未提交的修改同步到数据模型，避免预览落后于界面
 */
function syncYamlPreviewSource() {
	commitFormEdit();
	if (skillsActive) {
		if (!activeSkill) return;
		activeSkill.update();
		if (activeComponent) activeComponent.update();
	} else if (activeClass) {
		activeClass.update();
	}
}

/**
 * 取出当前预览内容
 *
 * @returns {Object} { file: 文件名, text: YAML 源码 }
 */
function getYamlPreviewSource() {
	if (skillsActive) {
		if (!activeSkill) return { file: 'skills.yml', text: '' };
		return {
			file: (activeSkill.data[0].value || 'skill') + '.yml',
			text: activeSkill.getSaveString()
		};
	}
	if (!activeClass) return { file: 'classes.yml', text: '' };
	return {
		file: (activeClass.data[0].value || 'class') + '.yml',
		text: activeClass.getSaveString()
	};
}

/**
 * 重新生成并渲染源码
 */
function refreshYamlPreview() {
	var code = document.getElementById('yamlCode');
	if (!code) return;

	var previous = activeComponent;
	syncYamlPreviewSource();
	var source = getYamlPreviewSource();

	// 生成源码时组件会重建自己的表单并抢占属性面板，这里恢复到原来的编辑视图
	if (previous && previous !== activeComponent && previous.createFormHTML) {
		activeComponent = previous;
		previous.createFormHTML();
	}

	yamlPreviewText = source.text || '';
	code.innerHTML = highlightYaml(yamlPreviewText);
	code.scrollTop = 0;

	var name = document.getElementById('yamlFileName');
	if (name) name.textContent = source.file;

	var meta = document.getElementById('yamlMeta');
	if (meta) {
		var lines = source.text ? source.text.replace(/\n$/, '').split('\n').length : 0;
		meta.textContent = (skillsActive ? '技能' : '职业') + ' · ' + lines + ' 行';
	}
}

function openYamlPreview() {
	var panel = document.getElementById('yamlPreview');
	if (!panel) return;

	yamlPreviewOpen = true;
	panel.classList.add('open');

	var button = document.getElementById('yamlButton');
	if (button) button.classList.add('active');

	refreshYamlPreview();
	updateYamlPreviewLayout();
}

function closeYamlPreview() {
	yamlPreviewOpen = false;

	var panel = document.getElementById('yamlPreview');
	if (panel) {
		panel.classList.remove('open');
		panel.classList.remove('floating');
	}

	var resizer = document.getElementById('yamlResizer');
	if (resizer) resizer.style.display = 'none';

	var button = document.getElementById('yamlButton');
	if (button) button.classList.remove('active');

	var skillsPane = document.getElementById('skills');
	if (skillsPane) skillsPane.style.gridTemplateColumns = '';

	var classesPane = document.getElementById('classes');
	if (classesPane) classesPane.style.gridTemplateColumns = '';
}

/**
 * 属性面板当前是否以分栏形式占用布局宽度
 * （隐藏或窄屏抽屉模式下不占网格列）
 */
function isSkillFormDocked() {
	var form = document.getElementById('skillForm');
	if (!form) return false;
	var style = window.getComputedStyle(form);
	return style.display !== 'none' && style.position !== 'absolute';
}

/**
 * 列表栏的网格列宽：优先取 CSS 变量 --list-w 的计算值。
 * 折叠切换的过渡动画中途实测 getBoundingClientRect 会得到过渡宽度，
 * 把内联网格模板冻结在旧宽度，导致"源码预览打开时无法折叠"。
 */
function listColumnWidth(pane) {
	var cssWidth = parseFloat(window.getComputedStyle(pane).getPropertyValue('--list-w'));
	if (cssWidth > 0) return Math.round(cssWidth);
	var list = pane.querySelector('.listPane');
	return list ? Math.round(list.getBoundingClientRect().width) : 258;
}

/**
 * 计算预览列最多能占多宽（已扣除列表、属性面板、拖拽条与主编辑区的最小宽度）
 *
 * @returns {Number} 可用的宽度
 */
function availableYamlPaneWidth(container) {
	var containerWidth = container.clientWidth;
	var listWidth = listColumnWidth(container);
	var reserved = YAML_RESIZER_WIDTH;

	if (skillsActive && isSkillFormDocked()) {
		var form = document.getElementById('skillForm');
		if (form) {
			reserved += form.getBoundingClientRect().width + YAML_RESIZER_WIDTH;
		}
	}

	return Math.round(containerWidth - listWidth - reserved - YAML_MIN_EDIT_WIDTH);
}

/**
 * 计算预览列的实际宽度
 *
 * @returns {Number} 0 表示空间不足，需要悬浮显示
 */
function computeYamlPaneWidth(container) {
	var available = availableYamlPaneWidth(container);
	if (available < YAML_MIN_PREVIEW_WIDTH) return 0;

	var wanted = yamlPreviewWidth > 0 ? yamlPreviewWidth : YAML_MAX_PREVIEW_WIDTH;
	return Math.round(Math.max(YAML_MIN_PREVIEW_WIDTH, Math.min(available, wanted)));
}

/**
 * 根据当前标签页与可用空间，决定预览是分栏还是悬浮
 */
function updateYamlPreviewLayout() {
	var panel = document.getElementById('yamlPreview');
	if (!panel || !yamlPreviewOpen) return;

	var activePane = document.getElementById(skillsActive ? 'skills' : 'classes');
	var otherPane = document.getElementById(skillsActive ? 'classes' : 'skills');
	if (otherPane) otherPane.style.gridTemplateColumns = '';
	if (!activePane) return;

	// 预览面板与拖拽条必须挂在当前标签页容器里才能参与分栏
	if (panel.parentNode !== activePane) {
		activePane.appendChild(document.getElementById('yamlResizer') || createYamlResizer());
		activePane.appendChild(panel);
	}

	var resizer = document.getElementById('yamlResizer');
	var listWidth = listColumnWidth(activePane);
	var width = computeYamlPaneWidth(activePane);

	if (width > 0) {
		panel.classList.remove('floating');
		if (resizer) resizer.style.display = 'block';
		// 属性面板未打开时不占网格列，必须少用两列模板，
		// 否则预览会被自动布局放进中段的 auto 列
		var columns = listWidth + 'px minmax(0, 1fr) ';
		if (skillsActive && isSkillFormDocked()) {
			columns += 'auto auto ';
		}
		activePane.style.gridTemplateColumns = columns + YAML_RESIZER_WIDTH + 'px ' + width + 'px';
	} else {
		// 空间不足：脱离网格，悬浮在视口右侧
		activePane.style.gridTemplateColumns = '';
		if (resizer) resizer.style.display = 'none';
		panel.classList.add('floating');
	}
}

/**
 * 复制源码到剪贴板（不支持 Clipboard API 时退回到选中复制）
 */
function copyYamlPreview() {
	var text = yamlPreviewText || '';

	function fallback() {
		var area = document.createElement('textarea');
		area.value = text;
		area.style.position = 'fixed';
		area.style.opacity = '0';
		document.body.appendChild(area);
		area.select();
		var ok = false;
		try {
			ok = document.execCommand('copy');
		} catch (e) {
			ok = false;
		}
		document.body.removeChild(area);
		toast(ok ? '已复制 YAML 源码' : '复制失败，请手动选择复制', ok ? 'ok' : 'warn');
	}

	if (navigator.clipboard && navigator.clipboard.writeText) {
		navigator.clipboard.writeText(text).then(function() {
			toast('已复制 YAML 源码');
		}, fallback);
	} else {
		fallback();
	}
}

/* --------------------------------------------------------------------------
   YAML 源码语法高亮
   --------------------------------------------------------------------------
   按 Notepad++ 默认 YAML 高亮的记号分类着色（键 / 值 / 字符串 / 数字 / 关键字 /
   注释 / 运算符 / 锚点 / 文档标记），颜色针对深色界面调整，具体色值见 style.css。
   -------------------------------------------------------------------------- */

var YAML_TOKEN_CLASS = {
	key: 'yaml-key',            // 键名（Notepad++: IDENTIFIER）
	string: 'yaml-string',      // 引号字符串（TEXT）
	number: 'yaml-number',      // 数字（NUMBER）
	keyword: 'yaml-keyword',    // true / false / null / yes / no / ~（KEYWORD）
	comment: 'yaml-comment',    // 注释（COMMENT）
	operator: 'yaml-operator',  // : - [ ] { } , | >（OPERATOR）
	reference: 'yaml-reference',// &锚点 *别名 !标签（REFERENCE）
	document: 'yaml-document'   // --- / ...（DOCUMENT）
};

var YAML_NUMBER_RE = /^[-+]?([0-9]+|[0-9]*\.[0-9]+|[0-9]+\.[0-9]*)([eE][-+]?[0-9]+)?$/;
var YAML_KEYWORD_RE = /^(true|false|null|yes|no|on|off|~)$/i;

function escapeYamlText(text) {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function yamlToken(kind, text) {
	if (!text) return '';
	return '<span class="' + YAML_TOKEN_CLASS[kind] + '">' + escapeYamlText(text) + '</span>';
}

/**
 * 找到引号字符串的结束位置（返回结束下标的后一位）
 */
function findYamlQuoteEnd(text, start) {
	var quote = text.charAt(start);
	for (var i = start + 1; i < text.length; i++) {
		var ch = text.charAt(i);
		if (quote === '"' && ch === '\\') {
			i += 1;
			continue;
		}
		if (ch === quote) {
			if (quote === "'" && text.charAt(i + 1) === "'") {
				i += 1;
				continue;
			}
			return i + 1;
		}
	}
	return text.length;
}

/**
 * 尝试把 "键: 值" 拆开，不是键值行时返回 null
 */
function splitYamlKey(text) {
	if (!text) return null;

	var first = text.charAt(0);
	if (first === '"' || first === "'") {
		var quoteEnd = findYamlQuoteEnd(text, 0);
		if (text.charAt(quoteEnd) === ':') {
			return { key: text.slice(0, quoteEnd), rest: text.slice(quoteEnd + 1) };
		}
		return null;
	}

	for (var i = 0; i < text.length; i++) {
		var ch = text.charAt(i);
		if (ch === '#' && (i === 0 || text.charAt(i - 1) === ' ')) return null;
		if (ch === ':' && (i + 1 >= text.length || text.charAt(i + 1) === ' ' || text.charAt(i + 1) === '\t')) {
			return { key: text.slice(0, i), rest: text.slice(i + 1) };
		}
		// 键里不会出现这些字符，出现说明这一行不是键值行
		if (ch === ',' || ch === '[' || ch === '{') return null;
	}
	return null;
}

function classifyYamlScalar(token) {
	if (YAML_NUMBER_RE.test(token)) return 'number';
	if (YAML_KEYWORD_RE.test(token)) return 'keyword';
	return null;
}

/**
 * 高亮一行的值部分（冒号 / 列表短横线之后）
 */
function highlightYamlValue(text) {
	var out = '';
	var i = 0;
	var flowDepth = 0;

	while (i < text.length && text.charAt(i) === ' ') {
		out += ' ';
		i += 1;
	}

	while (i < text.length) {
		var ch = text.charAt(i);

		// 行内注释
		if (ch === '#' && (i === 0 || text.charAt(i - 1) === ' ' || text.charAt(i - 1) === '\t')) {
			out += yamlToken('comment', text.slice(i));
			break;
		}

		// 引号字符串
		if (ch === '"' || ch === "'") {
			var quoteEnd = findYamlQuoteEnd(text, i);
			out += yamlToken('string', text.slice(i, quoteEnd));
			i = quoteEnd;
			continue;
		}

		// 锚点 / 别名 / 标签
		if (ch === '&' || ch === '*' || ch === '!') {
			var refEnd = i + 1;
			while (refEnd < text.length && !/[\s,[\]{}]/.test(text.charAt(refEnd))) refEnd += 1;
			out += yamlToken('reference', text.slice(i, refEnd));
			i = refEnd;
			continue;
		}

		// 流式集合的括号 / 逗号
		if (ch === '[' || ch === '{') {
			flowDepth += 1;
			out += yamlToken('operator', ch);
			i += 1;
			continue;
		}
		if (ch === ']' || ch === '}') {
			if (flowDepth > 0) flowDepth -= 1;
			out += yamlToken('operator', ch);
			i += 1;
			continue;
		}
		if ((ch === ',' || ch === ':') && flowDepth > 0) {
			out += yamlToken('operator', ch);
			i += 1;
			continue;
		}

		// 块标量标记 |  |-  >  >+
		var rest = text.slice(i);
		if ((ch === '|' || ch === '>') && /^[|>][+-]?[0-9]?$/.test(rest.replace(/\s+$/, ''))) {
			out += yamlToken('operator', rest);
			break;
		}

		// 普通标量：读到空白或流式分隔符为止
		var end = i;
		while (end < text.length && !/[\s,[\]{}]/.test(text.charAt(end))) end += 1;
		if (end === i) {
			out += escapeYamlText(ch);
			i += 1;
			continue;
		}

		var scalar = text.slice(i, end);
		var kind = classifyYamlScalar(scalar);
		out += kind ? yamlToken(kind, scalar) : escapeYamlText(scalar);
		i = end;
	}

	return out;
}

/**
 * 高亮一行
 */
function highlightYamlLine(line) {
	var lead = /^[ ]*/.exec(line)[0];
	var text = line.slice(lead.length);
	var out = lead;

	if (text === '') return out;

	// 整行注释
	if (text.charAt(0) === '#') return out + yamlToken('comment', text);

	// 文档起始 / 结束标记
	if (/^(---|\.\.\.)(\s|$)/.test(text)) return out + yamlToken('document', text);

	// 列表项的短横线
	if (text === '-' || text.slice(0, 2) === '- ') {
		out += yamlToken('operator', '-');
		text = text.slice(1);
		if (text === '') return out;
		out += ' ';
		text = text.slice(1);
		if (text === '') return out;
	}

	var pair = splitYamlKey(text);
	if (pair) {
		out += yamlToken('key', pair.key) + yamlToken('operator', ':');
		return out + highlightYamlValue(pair.rest);
	}

	return out + highlightYamlValue(text);
}

/**
 * 把整段 YAML 源码转成带高亮的 HTML
 */
function highlightYaml(text) {
	if (!text) return '';

	var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
	while (lines.length && lines[lines.length - 1] === '') lines.pop();

	var out = [];
	for (var i = 0; i < lines.length; i++) {
		out.push(highlightYamlLine(lines[i]));
	}
	return out.join('\n');
}

/* --------------------------------------------------------------------------
   快捷键
   -------------------------------------------------------------------------- */

function bindShortcuts() {
	document.addEventListener('keydown', function(e) {
		var key = (e.key || '').toLowerCase();
		var tag = (e.target.tagName || '').toLowerCase();
		var typing = tag === 'input' || tag === 'textarea' || tag === 'select';

		if (key === 'escape') {
			if (isConfirmOpen()) {
				hideConfirm();
				return;
			}
			if (typing) return;

			if (yamlPreviewOpen) {
				closeYamlPreview();
				return;
			}

			var componentChooser = document.getElementById('componentChooser');
			var triggerChooser = document.getElementById('triggerChooser');
			if ((componentChooser && componentChooser.style.display === 'block')
				|| (triggerChooser && triggerChooser.style.display === 'block')
				|| document.getElementById('skillForm').style.display === 'block') {
				showSkillPage('builder');
			}
			return;
		}

		if (!(e.ctrlKey || e.metaKey)) return;

		if (key === 's') {
			e.preventDefault();
			document.getElementById('saveButton').click();
			return;
		}

		if (key === 'f') {
			e.preventDefault();
			var chooserOpen = document.getElementById('componentChooser').style.display === 'block' ? 'componentSearch'
				: (document.getElementById('triggerChooser').style.display === 'block' ? 'triggerSearch' : 'treeSearch');
			var input = document.getElementById(chooserOpen);
			if (input) {
				input.focus();
				input.select();
			}
		}
	});
}

var skillsActive = true;

// Set up event listeners when the page loads
window.onload = function() 
{
    var isOpera = !!window.opera || navigator.userAgent.indexOf(' OPR/') >= 0;
    var isFirefox = typeof InstallTrigger !== 'undefined';   // Firefox 1.0+
    var isChrome = !!window.chrome && !isOpera;              // Chrome 1+
    var badBrowser = !isOpera && !isFirefox && !isChrome;
    document.getElementById('badBrowser').style.display = badBrowser ? 'block' : 'none';
    if (badBrowser) {
        return;
    }
    
	document.getElementById('addTrigger').addEventListener('click', function(e) {
		activeComponent = activeSkill;
		showSkillPage('triggerChooser');
	});
	
	document.getElementById('skillTab').addEventListener('click', function(e) {
		switchToSkills();
        
	});
	document.getElementById('classTab').addEventListener('click', function(e) {
		switchToClasses();
	});
	
	var cancelButtons = document.querySelectorAll('.cancelButton');
	for (var i = 0; i < cancelButtons.length; i++)
	{
		cancelButtons[i].addEventListener('click', function(e) {
			showSkillPage('builder');
		});
	}

	// 点击浮层空白处关闭选择器
	var choosers = document.querySelectorAll('.chooser');
	for (var i = 0; i < choosers.length; i++)
	{
		choosers[i].addEventListener('click', function(e) {
			if (e.target === this) {
				showSkillPage('builder');
			}
		});
	}

	// 主题切换按钮
	initTheme();

	// 左侧列表栏收起 / 展开（先恢复上次状态，再排布其余面板）
	initListPaneToggle();

	// 右侧属性面板拖拽调宽
	initFormResizer();

	// 组件树统一宽度（长名称自动拉宽全部卡片）
	initTreeWidthSync();

	// YAML 源码预览
	initYamlPreview();

	// 确认弹层
	document.getElementById('confirmCancel').addEventListener('click', hideConfirm);
	document.getElementById('confirmOk').addEventListener('click', function() {
		var callback = confirmCallback;
		hideConfirm();
		if (callback) callback();
	});
	document.getElementById('confirmDialog').addEventListener('click', function(e) {
		if (e.target === this) hideConfirm();
	});

	// 组件树搜索与快捷键
	bindTreeSearch();
	bindShortcuts();
    
    var attribs = localStorage.getItem('attribs');
    var skillData = localStorage.getItem('skillData');
    var skillIndex = localStorage.getItem('skillIndex');
    var classData = localStorage.getItem('classData');
    var classIndex = localStorage.getItem('classIndex');
    if (attribs) {
        ATTRIBS = attribs.split(",");
    }
    if (skillData) {
        skills = [];
        document.getElementById('skillList').remove(0);
        loadSkillText(skillData);
        if (skillIndex) {
            document.getElementById('skillList').selectedIndex = parseInt(skillIndex);
            activeSkill = skills[Math.max(0, Math.min(skills.length - 1, parseInt(skillIndex)))];
            activeSkill.apply();
            showSkillPage('builder');
        }
    }
    if (classData) {
        classes = [];
        document.getElementById('classList').remove(0);
        loadClassText(classData);
        if (classIndex) {
            document.getElementById('classList').selectedIndex = parseInt(classIndex);
            activeClass = classes[Math.max(0, Math.min(classes.length - 1, parseInt(classIndex)))];
            activeClass.createFormHTML();
        }
    }
    if (localStorage.getItem('skillsActive') == 'false') {
        switchToClasses();
    }
}

function switchToSkills() {
    if (!skillsActive) 
    {
        document.getElementById('skillTab').className = 'tab tabLeft tabActive';
        document.getElementById('classTab').className = 'tab tabRight';
        document.getElementById('skills').style.display = 'grid';
        document.getElementById('classes').style.display = 'none';
        skillsActive = true;
        afterTabSwitch();
    }
}

function switchToClasses() {
    if (skillsActive) 
    {
        document.getElementById('classTab').className = 'tab tabRight tabActive';
        document.getElementById('skillTab').className = 'tab tabLeft';
        document.getElementById('classes').style.display = 'grid';
        document.getElementById('skills').style.display = 'none';
        skillsActive = false;
        afterTabSwitch();
    }
}

/**
 * 切换标签页后把 YAML 预览移到当前视图，并按新空间重新排布
 */
function afterTabSwitch() {
    // 技能视图重新可见后需要实测卡片宽度（隐藏时测得为 0）
    scheduleTreeWidthSync();
    if (!yamlPreviewOpen) return;
    updateYamlPreviewLayout();
    refreshYamlPreview();
}

/**
 * Returns the view back to the skill builder when in the skill tab
 */
function showSkillPage(name) 
{
	// 离开属性面板前先提交未确认的修改，避免切换组件时丢失参数
	if (name !== 'skillForm') commitFormEdit();

	// 组件树常驻，属性表单作为右侧面板共存，选择器以浮层形式打开
	hideOptionTip();
	setPageStyle('builder', 'builder');
	setPageStyle('skillForm', name);
	setPageStyle('componentChooser', name);
	setPageStyle('triggerChooser', name);

	// 拖拽条只在属性面板可见时出现
	var resizer = document.getElementById('formResizer');
	if (resizer) {
		resizer.style.display = (name == 'skillForm') ? 'block' : 'none';
	}

	if (name == 'componentChooser' || name == 'triggerChooser') {
		resetOptionSearch();
	}

	// 属性面板的出现 / 消失会改变可用宽度，预览需重新判断分栏还是悬浮
	if (yamlPreviewOpen) {
		updateYamlPreviewLayout();
	}
}

/**
 * Sets the style for the page based on the current visible one
 */
function setPageStyle(name, visible)
{
	document.getElementById(name).style.display = (visible == name ? 'block' : 'none');
}

/**
 * Represents an attribute of a skill or class
 *
 * @param {string} key   - the config key for the attribute
 * @param {double} base  - the starting value for the attribute
 * @param {double} scale - the increase of the value per level
 *
 * @constructor
 */ 
function Attribute(key, base, scale) 
{
	this.key = key;
	this.base = base;
	this.scale = scale;
}

/**
 * Saves text data to a file locally
 *
 * Code slightly modified from this page:
 * https://thiscouldbebetter.wordpress.com/2012/12/18/loading-editing-and-saving-a-text-file-in-html5-using-javascrip/
 */ 
function saveToFile(file, data) 
{
	var textFileAsBlob = new Blob([data], { type: 'text/plain;charset=utf-8' });

	var downloadLink = document.createElement("a");
	downloadLink.download = file;
	downloadLink.innerHTML = "Download File";
	if (window.webkitURL != null)
	{
		// Chrome allows the link to be clicked
		// without actually adding it to the DOM.
		downloadLink.href = window.webkitURL.createObjectURL(textFileAsBlob);
	}
	else
	{
		// Firefox requires the link to be added to the DOM
		// before it can be clicked.
		downloadLink.href = window.URL.createObjectURL(textFileAsBlob);
		downloadLink.onclick = function(e) { document.body.removeChild(event.target); };
		downloadLink.style.display = "none";
		document.body.appendChild(downloadLink);
	}

	downloadLink.click();
}

// Prepares for handling dropped files
document.addEventListener('dragover', function(e) {
    e.stopPropagation();
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
}, false);

// Examines dropped files and sets up loading applicable ones
document.addEventListener('drop', function(e) {
    e.stopPropagation();
    e.preventDefault();
    for (var i = 0; i < e.dataTransfer.files.length; i++) {
		var file = e.dataTransfer.files[i];
        if (file.name.indexOf('.yml') == -1) continue;
		var reader = new FileReader();
        if (file.name.indexOf('skills') == 0) {
            reader.onload = loadSkills;
        }
        else if (file.name.indexOf('classes') == 0) {
            reader.onload = loadClasses;
        }
        else {
			reader.onload = loadIndividual;
        }
        reader.readAsText(file);
    }
}, false);

// Loads an individual skill or class file
function loadIndividual(e) {
	var text = e.target.result;
    if (text.indexOf('global:') >= 0)
    {
        loadAttributes(e);
    }
	else if (text.indexOf('components:') >= 0 || (text.indexOf('group:') == -1 && text.indexOf('combo:') == -1 && text.indexOf('skills:') == -1))
	{
		loadSkills(e);
	}
	else 
	{
		loadClasses(e);
	}
}

// Loads attribute data from a file
// e - event details
function loadAttributes(e) {
    var text = e.target.result;
    document.activeElement.blur();
    var yaml = parseYAML(text);
    ATTRIBS = Object.keys(yaml);
    if (!skillsActive) {
        activeClass.update();
        activeClass.createFormHTML();
    }
    localStorage.setItem('attribs', ATTRIBS);
}

// Loads skill data from a file after it has been read
// e - event details
function loadSkills(e) {
    var text = e.target.result;
    document.activeElement.blur();
    loadSkillText(text);
}

// Loads skill data from a string
function loadSkillText(text) {
    
	// 数据即将被覆盖，先断开旧表单，避免自动保存把界面旧值写回新数据
	discardFormEdit();

	// Load new skills
	var data = parseYAML(text);
	for (var key in data)
	{
		if (data[key] instanceof YAMLObject && key != 'loaded')
		{
			if (isSkillNameTaken(key))
			{
				getSkill(key).load(data[key]);
				if (getSkill(key) == activeSkill)
				{
					activeSkill.apply();
					showSkillPage('builder');
				}
			}
			else
			{
				addSkill(key).load(data[key]);
			}
		}
	}
}

// Loads class data from a file after it has been read
// e - event details
function loadClasses(e) {
    var text = e.target.result;
    document.activeElement.blur();
    loadClassText(text);
}
	
// Loads class data from a string
function loadClassText(text) {
    
	// 数据即将被覆盖，先断开旧表单，避免自动保存把界面旧值写回新数据
	discardFormEdit();

	// Load new classes
	var data = parseYAML(text);
	for (var key in data)
	{
		if (data[key] instanceof YAMLObject && key != 'loaded' && !isClassNameTaken(key))
		{
			if (isClassNameTaken(key))
			{
				getClass(key).load(data[key]);
				if (getClass(key) == activeClass)
				{
					activeClass.createFormHTML();
				}
			}
			else
			{
				addClass(key).load(data[key]);
			}
		}
	}
}

/**
 * Loads a section of config data
 */
function loadSection(data) 
{	
	this.components = [];
	for (var x in data) {
		if (x == this.dataKey) {
			var attribs = data[x];
			for (var y in attribs) {
				for (var i = 0; i < this.data.length; i++) {
					if (this.data[i].key == y && this.data[i].load) {
						this.data[i].load(attribs[y]);
						break;
					} else if (this.data[i].key + '-base' == y && this.data[i].loadBase) {
						this.data[i].loadBase(attribs[y]);
						break;
					} else if (this.data[i].key + '-scale' == y && this.data[i].loadScale) {
						this.data[i].loadScale(attribs[y]);
						break;
					} else if (this.data[i].key == y && y === "mana-tick") {
						this.data[i].loadValue(attribs[y]);
					}
				}
			}
		} else if (x == this.componentKey) {
			var components = data[x];
			for (var y in components)
			{
				var type = components[y].type;
				var list;
				if (type == Type.TRIGGER)
				{
					list = Trigger;
				}
				else if (type == Type.TARGET)
				{
					list = Target;
				}
				else if (type == Type.CONDITION)
				{
					list = Condition;
				}
				else if (type == Type.MECHANIC)
				{	
					list = Mechanic;
				}
				
				var key = y;
				if (key.indexOf('-') > 0) key = key.substring(0, key.indexOf('-'));
				if (list !== undefined)
				{
					for (var z in list)
					{
						if (list[z].name.toLowerCase() == key.toLowerCase())
						{
							var component = new list[z].construct();
							component.parent = this;
							this.components.push(component);
							component.load(components[y]);
						}
					}
				}
			}
		}
		else if (this.dataKey != 'data')
		{
			for (var i = 0; i < this.data.length; i++)
			{
				if (this.data[i].key == x)
				{
					if (!this.data[i].load)
					{
						debugger;
					}
					this.data[i].load(data[x]);
					break;
				}
				else if (this.data[i].key + '-base' == x)
				{
					this.data[i].loadBase(data[x]);
					break;
				}
				else if (this.data[i].key + '-scale' == x)
				{
					this.data[i].loadScale(data[x]);
					break;
				}
			}
		}
	}
}

/**
 * Remember the current session data for next time
 */
window.onbeforeunload = function() {
    localStorage.setItem('skillData', getSkillSaveData());
    localStorage.setItem('classData', getClassSaveData());
    localStorage.setItem('skillsActive', this.skillsActive ? 'true' : 'false');
    localStorage.setItem('skillIndex', document.getElementById('skillList').selectedIndex);
    localStorage.setItem('classIndex', document.getElementById('classList').selectedIndex);
}