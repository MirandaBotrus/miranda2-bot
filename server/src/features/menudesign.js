export default {
  id: 'menudesign',
  name: 'Дизайн меню',
  description:
    'Шапка и подвал меню команд. Плейсхолдер {group} — название группы.',
  category: 'Сервис',
  defaultEnabled: true,
  menu: [],

  settingsSchema: [
    {
      key: 'header',
      type: 'textarea',
      label: 'Шапка меню ({group} — название группы)',
      default: '┏━━  *КОМАНДЫ БОТА* ━━┓\n🏷 Группа: {group}'
    },
    {
      key: 'footer',
      type: 'textarea',
      label: 'Подвал меню',
      default: '┗━━ ⚡ Сделано с любовью ━━┛'
    }
  ],

  async execute() {}
};