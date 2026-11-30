package com.sucy.skill.hook.mythic.mechanic;

import com.sucy.skill.SkillAPI;
import com.sucy.skill.api.skills.Skill;
import io.lumine.xikage.mythicmobs.adapters.AbstractEntity;
import io.lumine.xikage.mythicmobs.io.MythicLineConfig;
import io.lumine.xikage.mythicmobs.mobs.ActiveMob;
import io.lumine.xikage.mythicmobs.skills.ITargetedEntitySkill;
import io.lumine.xikage.mythicmobs.skills.SkillMechanic;
import io.lumine.xikage.mythicmobs.skills.SkillMetadata;
import io.lumine.xikage.mythicmobs.skills.damage.DamageMetadata;
import io.lumine.xikage.mythicmobs.skills.placeholders.parsers.PlaceholderString;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.attribute.Attribute;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;

public class MythicDamageMechanic extends SkillMechanic implements ITargetedEntitySkill {

    protected double value;
    protected PlaceholderString classifier;


    // multiplier   =   目标总生命值百分比伤害
    // missing      =   目标已损失生命值的百分比
    // left         =   目标剩余生命值的百分比
    // edc          =   根据发起者的原版攻击力属性 * 倍数
    // skillLevel
    protected PlaceholderString type;
    protected Boolean trueDamage = false;

    protected Skill skill = new Skill("MythicMobs_Cast_Damage", "Dynamic", 1) {};

    public MythicDamageMechanic(String line, MythicLineConfig mlc) {
        super(line, mlc);
        this.value = mlc.getDouble(new String[]{"value", "v"}, 0.0);
        this.classifier = PlaceholderString.of(mlc.getString(new String[]{"classifier", "class", "c"}, ""));
        this.type = PlaceholderString.of(mlc.getString(new String[]{"type", "t"}, ""));
        this.trueDamage = mlc.getBoolean(new String[]{"true"}, false);
        //System.out.println("trueDamage "+trueDamage);
    }


    @Override
    public boolean castAtEntity(SkillMetadata data, AbstractEntity t) {
        if (Bukkit.isPrimaryThread()) {
            return sync(data, t);
        } else {
            //SkillAPI.singleton().getLogger().warning("MythicDamageMechanic 禁止异步触发伤害 by "+line);
            Bukkit.getScheduler().runTask(SkillAPI.singleton(), () -> sync(data, t));
            return true;

        }
    }

    private boolean sync(SkillMetadata data, AbstractEntity t) {

        if (value < 0) {
            return false;
        }
        if (t.isDead()) {
            return false;
        }

        if (t.isLiving() && t.getHealth() <= 0.0d) {
            return false;
        }

        Entity c = data.getCaster().getEntity().getBukkitEntity();
        if (!(c instanceof LivingEntity)) {
            return false;
        }
        LivingEntity damager = (LivingEntity) c;

        Entity targetSkill = t.getBukkitEntity();
        if (!(targetSkill instanceof LivingEntity)) {
            return false;
        }
        LivingEntity target = (LivingEntity) targetSkill;
        try {
            String pString = type.get(data).toLowerCase();
            double amount;
            switch (pString) {
                case "multiplier":
                    // 目标总生命值百分比伤害
                    amount = value * target.getMaxHealth() / 100;
                    break;
                case "missing":
                    // 已损失生命值的百分比
                    amount = value * (target.getMaxHealth() - target.getHealth()) / 100;
                    break;
                case "left":
                    // 剩余生命值的百分比
                    amount = value * target.getHealth() / 100;
                    break;
                case "edc":
                    try {
                        amount = value * damager.getAttribute(Attribute.GENERIC_ATTACK_DAMAGE).getBaseValue();
                    } catch (Throwable e) {
                        amount = value * ((ActiveMob) data.getCaster()).getDamage();
                    }
                    break;
                default:
                    amount = value;
                    break;
            }


            DamageMetadata meta = new DamageMetadata(
                    data.getCaster(),
                    amount,
                    classifier.get(data),
                    trueDamage,
                    true,
                    trueDamage
            );
            data.getCaster().setUsingDamageSkill(true);
            data.getCaster().getEntity().setMetadata("doing-skill-damage", true);
            t.setMetadata("skill-damage", meta);

            //System.out.println("攻击伤害: " + amount + " trueDamage: " + trueDamage);
            if (trueDamage) {
                skill.trueDamageAndBack(target, amount, damager, classifier.get(data),(it) -> {
                    if (data.getCaster() instanceof ActiveMob) {
                        ((ActiveMob)data.getCaster()).setLastDamageSkillAmount(it);
                    }
                });
            } else {
                skill.damageAndBack(target, amount,
                        damager, classifier.get(data), true, false, (it) -> {
                    if (data.getCaster() instanceof ActiveMob) {
                        ((ActiveMob)data.getCaster()).setLastDamageSkillAmount(it);
                    }
                });
            }
        } catch (Exception e) {
            e.printStackTrace();
        } finally {
            data.getCaster().getEntity().removeMetadata("doing-skill-damage");
            data.getCaster().setUsingDamageSkill(false);
            t.removeMetadata("skill-damage");
        }
        return true;
    }

}
