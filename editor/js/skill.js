/**
 * Represents the data for a dynamic skill
 *
 * @param {string} name - the name of the skill
 *
 * @constructor
 */
function Skill(name) {

	this.components = [];

	// Included to simplify code when adding components
	this.html = document.getElementById('builderContent');
	
	this.dataKey = 'attributes';
	this.componentKey = 'components';
	
	// Skill data
    var iconList = materialList.slice(0);
    iconList.splice(materialList.indexOf('Arrow'), 1);
	this.data = [
		new StringValue('技能名称', 'name', name)
			.setTooltip('技能的名称。这不应包含颜色代码'),
		new StringValue('种类', 'type', 'Dynamic')
			.setTooltip('The flavor text describing the skill such as "AOE utility" or whatever you want it to be'),
		new IntValue('最大等级', 'max-level', 5)
			.setTooltip('The maximum level the skill can reach'),
		new ListValue('技能条件', 'skill-req', ['None'], 'None')
			.setTooltip('The skill that needs to be upgraded before this one can be unlocked'),
		new IntValue('技能等级条件', 'skill-req-lvl', 1)
			.setTooltip('The level that the required skill needs to reach before this one can be unlocked'),
		new ListValue('权限', 'needs-permission', ['True', 'False'], 'False')
			.setTooltip('Whether or not this skill requires a permission to unlock. The permission would be "skillapi.skill.{skillName}"'),
		new AttributeValue('等级条件', 'level', 1, 0)
			.setTooltip('The class level the player needs to be before unlocking or upgrading this skill'),
		new AttributeValue('技能点', 'cost', 1, 0)
			.setTooltip('The amount of skill points needed to unlock and upgrade this skill'),
		new AttributeValue('技能冷却', 'cooldown', 0, 0)
			.setTooltip('The time in seconds before the skill can be cast again (only works with the Cast trigger)'),

		new AttributeValue('百分比体力消耗', 'mana-ratio', 0, 0)
			.setTooltip('使用此技能扣除百分比体力值'),
		new AttributeValue('Mana', 'mana', 0, 0)
			.setTooltip('The amount of mana it takes to cast the skill (only works with the Cast trigger)'),

		new AttributeValue('Mana Tick', 'mana-tick', 1000, 0)
			.setTooltip('法力值恢复延时'),
		new AttributeValue('Min Spent', 'points-spent-req', 0, 0)
			.setTooltip('The amount of skill points that need to be spent before upgrading this skill'),
		new StringValue('释放消息', 'msg', '&6{player} &2has cast &6{skill}')
			.setTooltip('The message to display to players around the caster when the skill is cast. The radius of the area is in the config.yml options'),
        new StringValue('Combo', 'combo', '')
			.setTooltip('The click combo to assign the skill (if enabled). Use L, R, and S for the types of clicks separated by spaces. For example, "L L R R" would work for 4 click combos.'),
        new ListValue('Indicator', 'indicator', [ '2D', '3D', 'None' ], '2D')
			.setTooltip('[PREMIUM] What sort of display to use for cast previews. This applies to the "hover bar" in the casting bars setup.'),
		new ListValue('图标', 'icon', iconList, 'Jack O Lantern')
			.setTooltip('The item used to represent the skill in skill trees'),
		new IntValue('图标 Data', 'icon-data', 0)
			.setTooltip('The data/durability value of the item used to represent the skill in skill trees'),
		new StringListValue('图标 Lore', 'icon-lore', [
			'&d{name} &7({level}/{max})',
			'&2种类: &6{type}',
			'',
			'{req:level}等级: {attr:level}',
			'{req:cost}技能点: {attr:cost}',
			'',
			'&2Mana: {attr:mana}',
			'&2冷却: {attr:cooldown}'
		]).setTooltip('The description shown for the item in skill trees. Include values of mechanics such as damage dealt using their "Icon Key" values'),
		new StringListValue('Incompatible', 'incompatible', []).setTooltip('List of skill names that must not be upgraded in order to upgrade this skill')
	];
}

/**
 * Applies the skill data to the HTML page, overwriting any previous data
 */ 
Skill.prototype.apply = function() 
{
	var builder = document.getElementById('builderContent');
	builder.innerHTML = '';
	
	// Set up the builder content
	for (var i = 0; i < this.components.length; i++)
	{
		this.components[i].createBuilderHTML(builder);
	}
}

/**
 * Creates the form HTML for editing the skill and applies it to
 * the appropriate area on the page
 */
Skill.prototype.createFormHTML = function()
{
	// 切换编辑对象前，先把上一个组件未确认的修改写回数据
	if (formOwner !== this && typeof commitFormEdit === 'function') {
		commitFormEdit();
	}

	var form = document.createElement('form');
	
	var header = document.createElement('h4');
	header.innerHTML = '技能-基本信息';
	form.appendChild(header);
	
    form.appendChild(document.createElement('hr'));
    form.appendChild(this.createEditButton(form));
    form.appendChild(document.createElement('hr'));
	
	this.data[3].list.splice(1, this.data[3].list.length - 1);
	for (var i = 0; i < skills.length; i++)
	{
		if (skills[i] != this) 
		{
			this.data[3].list.push(skills[i].data[0].value);
		}
	}
	for (var i = 0; i < this.data.length; i++)
	{
		this.data[i].createHTML(form);
	}
	
	var hr = document.createElement('hr');
	form.appendChild(hr);
	
	form.appendChild(this.createEditButton(form));
	
	var target = document.getElementById('skillForm');
	target.innerHTML = '';
	target.appendChild(form);
	this.form = form;
	formOwner = this;
}

Skill.prototype.createEditButton = function(form) {
    var done = document.createElement('h5');
	done.className = 'doneButton';
	done.innerHTML = '返回';
	done.skill = this;
	done.form = form;
	done.addEventListener('click', function(e) {
		this.skill.update();
		var list = document.getElementById('skillList');
		list[list.selectedIndex].text = this.skill.data[0].value;
		this.form.parentNode.removeChild(this.form);
		showSkillPage('builder');
	});
    return done;
}

/**
 * Updates the skill data from the details form if it exists
 */
Skill.prototype.update = function() {
	var index;
	var list = document.getElementById('skillList');
	for (var i = 0; i < skills.length; i++) {
		if (skills[i] === this) {
			index = i;
			break;
		}
	}
	// 已被删除的技能不再回写，避免自动保存时访问不存在的列表项
	if (index === undefined || !list[index]) return;
	var prevName = this.data[0].value;
	for (var j = 0; j < this.data.length; j++) {
		this.data[j].update();
	}
	var newName = this.data[0].value;
	this.data[0].value = prevName;
	if (isSkillNameTaken(newName)) return;
	this.data[0].value = newName;
	list[index].text = this.data[0].value;
}

/**
 * Checks whether or not the skill is using a given trigger
 *
 * @param {string} trigger - name of the trigger to check
 *
 * @returns {boolean} true if using it, false otherwise
 */ 
Skill.prototype.usingTrigger = function(trigger) {
	for (var i = 0; i < this.components.length; i++) {
		if (this.components[i].name == trigger) return true;
	}
	return false;
}

/**
 * Creates and returns a save string for the skill
 */
Skill.prototype.getSaveString = function() {
	// 导出前先提交属性面板中未确认的修改，避免导出旧值
	if (typeof commitFormEdit === 'function') {
		commitFormEdit();
	}

	var node = {};
	var attrs = {};
	for (var i = 0; i < this.data.length; i++)
	{
		var input = this.data[i];
		var pairs = inputSavePairs(input);
		if (isAttribute(input))
		{
			for (var p = 0; p < pairs.length; p++) attrs[pairs[p][0]] = pairs[p][1];
			continue;
		}
		for (var q = 0; q < pairs.length; q++) node[pairs[q][0]] = pairs[q][1];
	}
	node.attributes = attrs;

	if (this.components.length > 0) {
		saveIndex = 0;
		var components = {};
		for (var j = 0; j < this.components.length; j++) {
			var component = this.components[j];
			components[component.getSaveKey()] = component.getSaveNode();
		}
		node.components = components;
	}

	var root = {};
	root[this.data[0].value] = node;
	return stringifyYAML(root);
}

function isAttribute(input) {
    return (input instanceof AttributeValue) || (input.key == 'incompatible');
}

/**
 * Loads skill data from the config lines stating at the given index
 *
 * @param {YAMLObject} data - the data to load
 *
 * @returns {Number} the index of the last line of data for this skill
 */
Skill.prototype.load = function(data) {
	if (data.active || data.embed || data.passive) {
		// Load old skill config for conversion
	} else {
		this.loadBase(data);
	}
}

Skill.prototype.loadBase = loadSection;

/**
 * Creates a new skill and switches the view to it
 *
 * @returns {Skill} the new skill
 */ 
function newSkill() {
	var id = 1;
	while (isSkillNameTaken('Skill ' + id)) id++;
	
	activeSkill = addSkill('Skill ' + id);
	
	var list = document.getElementById('skillList');
	list.selectedIndex = list.length - 2;
	
	activeSkill.apply();
	activeSkill.createFormHTML();
	showSkillPage('skillForm');
	return activeSkill;
}

/**
 * Adds a skill to the editor without switching the view to it
 *
 * @param {string} name - the name of the skill to add
 *
 * @returns {Skill} the added skill
 */ 
function addSkill(name) {
	var skill = new Skill(name);
	skills.push(skill);
	
	var option = document.createElement('option');
	option.text = name;
	var list = document.getElementById('skillList');
	list.add(option, list.length - 1);
	
	return skill;
}

/**
 * Checks whether or not a skill name is currently taken
 *
 * @param {string} name - name to check for
 *
 * @returns {boolean} true if the name is taken, false otherwise
 */ 
function isSkillNameTaken(name)
{
	return getSkill(name) != null;
}

/**
 * Retrieves a skill by name
 *
 * @param {string} name - name of the skill to retrieve
 *
 * @returns {Skill} the skill with the given name or null if not found
 */
function getSkill(name) {
	name = name.toLowerCase();
	for (var i = 0; i < skills.length; i++)
	{
		if (skills[i].data[0].value.toLowerCase() == name) return skills[i];
	}
	return null;
}


var activeSkill = new Skill('Skill 1');
var activeComponent = undefined;
var skills = [activeSkill];
activeSkill.createFormHTML();
showSkillPage('skillForm');
